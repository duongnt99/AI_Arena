import { randomUUID } from "node:crypto";
import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { getToken } from "next-auth/jwt";
import WebSocket, { WebSocketServer, type RawData } from "ws";
import { prisma } from "@/lib/db/prisma";
import { getEnv } from "@/config/env";
import { allowedAppOrigins } from "@/config/allowed-app-hosts";
import {
  acquirePublisherSlot,
  databaseRolesToAppRoles,
  endPublisherSession,
  listLivePublisherSessions,
  listLivePublisherSessionsForMonitor,
  setPublisherStatus,
  touchPublisherSession,
  validateMonitorViewerAccess,
  validatePublisherAccess,
  validateViewerAccess,
} from "@/server/services/live-screen-service";
import type { Role } from "@/server/domain/permissions";
import { hasPermission } from "@/server/domain/permissions";
import { LiveScreenSignalingNegotiations } from "@/server/live-screen/negotiations";
import { readLiveScreenPresentationFocus } from "@/server/live-screen/presentation-focus";
import type { LiveScreenPresentationFocus } from "@/lib/live-screen-focus-client";
import { registerSignalingPresentationFocusRefresh } from "@/server/live-screen/signaling-focus-bridge";
import { getSignalingReplicaId } from "@/server/live-screen/signaling-replica";
import {
  canMarkDuelReady,
  duelCameraSessionKey,
  type DuelSourceKind,
} from "@/server/domain/live-duel";
import { validateDuelPublisherAccess, validateDuelViewerAccess } from "@/server/services/live-duel-service";

type PublisherState = {
  sessionId: string;
  contestSessionId: string;
  registrationId: string;
  participantId: string;
  slot: number;
  participantName: string;
  startedAt: string;
  /** "screen" = existing DB-backed screen share (default). "camera" = Live Duel webcam, in-memory only. */
  sourceKind: DuelSourceKind;
  micEnabled: boolean;
  ready: boolean;
};
type CameraSession = { publisher: PublisherState; status: string; connectionId: string; userId: string };
type ViewerMediaInterest = {
  focusToken: string;
  preferredParticipantId: string;
  subscribeMedia: boolean;
  /** Viewers only ever receive the source kind they asked for; legacy viewers are always "screen". */
  sourceKind: DuelSourceKind;
};
type ViewerState = ViewerMediaInterest & (
  | { kind: "single"; contestSessionId: string; registrationId: string }
  | { kind: "monitor"; contestSessionId: string; mediaRegistrationId: string | null });
type Connection = {
  id: string;
  ws: WebSocket;
  userId: string;
  roles: Role[];
  alive: boolean;
  protocolVersion: number;
  controlChain: Promise<void>;
  publisher?: PublisherState;
  viewer?: ViewerState;
};

const MAX_MESSAGE_BYTES = 128 * 1024;

function send(connection: Connection, message: Record<string, unknown>) {
  if (connection.ws.readyState === WebSocket.OPEN) connection.ws.send(JSON.stringify(message));
}

function parseMessage(data: RawData): Record<string, unknown> | null {
  const text = data.toString();
  if (Buffer.byteLength(text) > MAX_MESSAGE_BYTES) return null;
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function asString(value: unknown, max = 256): string {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : "";
}

function asSourceKind(value: unknown): DuelSourceKind {
  return value === "camera" ? "camera" : "screen";
}

export function attachLiveScreenSignaling(params: {
  server: HttpServer;
  handleNextUpgrade: (request: IncomingMessage, socket: Duplex, head: Buffer) => void;
}) {
  const env = getEnv();
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const connections = new Map<string, Connection>();
  const negotiations = new LiveScreenSignalingNegotiations();
  const focusRefreshes = new Map<string, Promise<void>>();
  const focusBroadcastSeq = new Map<string, number>();
  const publisherConnectionBySession = new Map<string, string>();
  const releaseTimers = new Map<string, NodeJS.Timeout>();
  // Live Duel webcam publishers live only in memory (like the rest of this process-pinned signaling state).
  const cameraSessions = new Map<string, CameraSession>();
  const allowedOrigins = new Set(
    allowedAppOrigins().length
      ? allowedAppOrigins()
      : (env.LIVE_SCREEN_ALLOWED_ORIGINS || new URL(env.APP_URL).origin)
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
  );
  const replicaId = getSignalingReplicaId();
  wss.on("error", (error) => {
    console.error("[live-screen-signaling]", {
      event: "wss-error",
      replicaId,
      message: error instanceof Error ? error.message : String(error),
    });
  });

  function detachAsync(task: Promise<unknown>, label: string) {
    task.catch((error) => {
      console.error("[live-screen-signaling]", {
        event: "async-error",
        label,
        replicaId,
        message: error instanceof Error ? error.message : String(error),
      });
    });
  }

  function registrationEmergencyHidden(focus: LiveScreenPresentationFocus | null, registrationId: string | null) {
    return Boolean(registrationId && focus?.hiddenRegistrationIds.includes(registrationId));
  }

  async function assertRegistrationNotEmergencyHidden(contestSessionId: string, registrationId: string | null) {
    if (!registrationId) return;
    const focus = await readLiveScreenPresentationFocus(contestSessionId);
    if (registrationEmergencyHidden(focus, registrationId)) {
      throw new Error("Luồng màn hình đã bị ẩn khẩn cấp.");
    }
  }

  function revokeEmergencyHiddenSubscriptions(focus: LiveScreenPresentationFocus) {
    const hidden = new Set(focus.hiddenRegistrationIds);
    if (!hidden.size) return;
    for (const connection of connections.values()) {
      const viewer = connection.viewer;
      if (!viewer || viewer.contestSessionId !== focus.contestSessionId) continue;
      if (viewer.kind === "single" && hidden.has(viewer.registrationId)) {
        notifyPublishersViewerLeft(connection.id, viewer);
        negotiations.removeViewer(connection.id);
        viewer.subscribeMedia = false;
        send(connection, { type: "error", message: "Luồng màn hình đã bị ẩn khẩn cấp." });
        connection.ws.close(4003, "Luồng đã bị ẩn khẩn cấp.");
        continue;
      }
      if (viewer.kind === "monitor" && viewer.mediaRegistrationId && hidden.has(viewer.mediaRegistrationId)) {
        const previous = viewer;
        notifyPublishersViewerLeft(connection.id, previous);
        negotiations.removeViewer(connection.id);
        connection.viewer = {
          ...previous,
          mediaRegistrationId: null,
          subscribeMedia: false,
        };
      }
    }
  }

  function logSignaling(
    event: "connected" | "disconnected" | "role" | "signal-dropped",
    connection: Connection,
    extra?: Record<string, string | null | undefined>,
  ) {
    const role = connection.publisher ? "publisher" : connection.viewer ? "viewer" : "pending";
    const sessionId = connection.publisher?.contestSessionId ?? connection.viewer?.contestSessionId;
    console.info("[live-screen-signaling]", {
      event,
      replicaId,
      connectionId: connection.id,
      userId: connection.userId,
      role,
      contestSessionId: sessionId,
      ...extra,
    });
  }

  function viewerWantsPublisherMedia(viewer: ViewerState, publisher: PublisherState) {
    if (!viewer.subscribeMedia || viewer.contestSessionId !== publisher.contestSessionId) return false;
    if (viewer.sourceKind !== publisher.sourceKind) return false;
    if (viewer.preferredParticipantId && viewer.preferredParticipantId !== publisher.participantId) return false;
    if (viewer.kind === "single") return viewer.registrationId === publisher.registrationId;
    return viewer.mediaRegistrationId === publisher.registrationId;
  }

  function viewersFor(publisher: PublisherState) {
    return [...connections.values()].filter((item) => {
      const viewer = item.viewer;
      if (!viewer || viewer.contestSessionId !== publisher.contestSessionId) return false;
      // Camera status never leaks to screen/monitor viewers and vice versa (Top 8 / Top 4 stay untouched).
      if (viewer.sourceKind !== publisher.sourceKind) return false;
      if (viewer.kind === "single") return viewer.registrationId === publisher.registrationId;
      return true;
    });
  }

  function broadcastPublisher(publisher: PublisherState, status: string) {
    for (const viewer of viewersFor(publisher)) {
      send(viewer, {
        type: "publisher-status",
        registrationId: publisher.registrationId,
        publisherConnectionId: publisherConnectionBySession.get(publisher.sessionId) ?? null,
        sessionId: publisher.sessionId,
        slot: publisher.slot,
        participantId: publisher.participantId,
        participantName: publisher.participantName,
        startedAt: publisher.startedAt,
        status,
        sourceKind: publisher.sourceKind,
        micEnabled: publisher.micEnabled,
        ready: publisher.ready,
      });
    }
  }

  async function stopCameraPublisher(connection: Connection, status: "STOPPED" | "DISCONNECTED") {
    const publisher = connection.publisher;
    if (!publisher) return;
    negotiations.removePublisher(connection.id);
    connection.publisher = undefined;
    const timer = releaseTimers.get(publisher.sessionId);
    if (timer) clearTimeout(timer);
    releaseTimers.delete(publisher.sessionId);
    if (publisherConnectionBySession.get(publisher.sessionId) !== connection.id) return;
    publisherConnectionBySession.delete(publisher.sessionId);
    cameraSessions.delete(publisher.sessionId);
    publisher.ready = false;
    broadcastPublisher(publisher, status === "STOPPED" ? "stopped" : "disconnected");
  }

  function cameraSnapshot(contestSessionId: string, registrationId: string) {
    return [...cameraSessions.values()]
      .filter((item) => item.publisher.contestSessionId === contestSessionId && item.publisher.registrationId === registrationId)
      .map((item) => ({
        registrationId,
        sessionId: item.publisher.sessionId,
        publisherConnectionId: publisherConnectionBySession.get(item.publisher.sessionId) ?? null,
        slot: item.publisher.slot,
        participantId: item.publisher.participantId,
        participantName: item.publisher.participantName,
        status: item.status,
        startedAt: item.publisher.startedAt,
        sourceKind: "camera" as const,
        micEnabled: item.publisher.micEnabled,
        ready: item.publisher.ready,
      }));
  }

  async function registerCameraPublisher(connection: Connection, message: Record<string, unknown>) {
    connection.protocolVersion = message.protocolVersion === 2 ? 2 : 1;
    const contestSessionId = asString(message.contestSessionId);
    if (!contestSessionId) throw new Error("Thiếu phiên thi.");
    // Eligible CK-V3 + enabled by BTC + team member of the current match, all re-checked server-side.
    const access = await validateDuelPublisherAccess({ userId: connection.userId, contestSessionId });
    if (connections.get(connection.id) !== connection) return;
    const sessionId = duelCameraSessionKey(contestSessionId, access.registration.id);
    const existing = cameraSessions.get(sessionId);
    if (existing && existing.userId !== connection.userId) {
      const holder = connections.get(existing.connectionId);
      if (holder && holder.ws.readyState === WebSocket.OPEN) {
        throw new Error("Camera của đội đang được một thành viên khác chia sẻ. Hãy dừng ở thiết bị kia trước.");
      }
    }
    const user = await prisma.user.findUnique({ where: { id: connection.userId }, include: { profile: true } });
    if (connections.get(connection.id) !== connection) return;
    const oldConnectionId = publisherConnectionBySession.get(sessionId);
    const timer = releaseTimers.get(sessionId);
    if (timer) clearTimeout(timer);
    releaseTimers.delete(sessionId);
    const publisher: PublisherState = {
      sessionId,
      contestSessionId,
      registrationId: access.registration.id,
      participantId: connection.userId,
      slot: 1,
      participantName: user?.profile?.fullName || user?.name || user?.email || "Thành viên",
      startedAt: existing?.publisher.startedAt ?? new Date().toISOString(),
      sourceKind: "camera",
      micEnabled: message.micEnabled === true,
      ready: false,
    };
    connection.publisher = publisher;
    cameraSessions.set(sessionId, { publisher, status: "connecting", connectionId: connection.id, userId: connection.userId });
    publisherConnectionBySession.set(sessionId, connection.id);
    logSignaling("role", connection, { publisherSessionId: sessionId, registrationId: publisher.registrationId, sourceKind: "camera" });
    if (oldConnectionId && oldConnectionId !== connection.id) {
      // One camera session per team: the replacement owns it immediately, so reconnects never duplicate.
      negotiations.removePublisher(oldConnectionId);
      const old = connections.get(oldConnectionId);
      if (old) old.ws.close(4001, "Kết nối mới đã thay thế kết nối cũ.");
    }
    send(connection, {
      type: "publisher-registered",
      sessionId,
      slot: 1,
      participantName: publisher.participantName,
      sourceKind: "camera",
      teamSide: access.team.side,
    });
    broadcastPublisher(publisher, "connecting");
    for (const viewer of viewersFor(publisher)) requestPublisherOffer(connection, viewer);
  }

  async function stopPublisher(connection: Connection, status: "STOPPED" | "DISCONNECTED") {
    const publisher = connection.publisher;
    if (!publisher) return;
    if (publisher.sourceKind === "camera") {
      await stopCameraPublisher(connection, status);
      return;
    }
    negotiations.removePublisher(connection.id);
    connection.publisher = undefined;
    if (publisherConnectionBySession.get(publisher.sessionId) === connection.id) {
      publisherConnectionBySession.delete(publisher.sessionId);
    }
    const timer = releaseTimers.get(publisher.sessionId);
    if (timer) clearTimeout(timer);
    releaseTimers.delete(publisher.sessionId);
    const result = await endPublisherSession(publisher.sessionId, connection.id, status);
    if (result.count > 0) broadcastPublisher(publisher, status === "STOPPED" ? "stopped" : "disconnected");
  }

  function notifyPublishersViewerLeft(viewerConnectionId: string, viewer: ViewerState) {
    negotiations.removeViewer(viewerConnectionId);
    for (const peer of connections.values()) {
      if (!peer.publisher || !viewerWantsPublisherMedia(viewer, peer.publisher)) continue;
      send(peer, { type: "viewer-left", viewerConnectionId });
    }
  }

  function requestPublisherOffer(publisher: Connection, viewer: Connection, restartId?: string) {
    if (!publisher.publisher || !viewer.viewer || !viewerWantsPublisherMedia(viewer.viewer, publisher.publisher)) return;
    const previous = negotiations.get(publisher.id, viewer.id);
    const next = negotiations.request(publisher.id, viewer.id, viewer.viewer.focusToken, restartId);
    if (!next) return;
    if (previous) send(publisher, { type: "viewer-left", viewerConnectionId: viewer.id, negotiationId: previous.id });
    send(publisher, { type: "viewer-joined", viewerConnectionId: viewer.id, negotiationId: next.id, focusToken: next.focusToken });
  }

  function requestFocusedPublisherOffers(viewer: Connection, restartId?: string) {
    for (const publisher of connections.values()) requestPublisherOffer(publisher, viewer, restartId);
  }

  async function refreshPresentationFocusInner(contestSessionId: string) {
    const focus = await readLiveScreenPresentationFocus(contestSessionId);
    if (!focus) return;
    revokeEmergencyHiddenSubscriptions(focus);
    const focusSeq = (focusBroadcastSeq.get(contestSessionId) ?? 0) + 1;
    focusBroadcastSeq.set(contestSessionId, focusSeq);
    await Promise.all([...connections.values()].map(async (viewer) => {
      if (viewer.viewer?.contestSessionId !== contestSessionId) return;
      try {
        const user = await prisma.user.findUnique({ where: { id: viewer.userId }, include: { roleAssignments: { where: { revokedAt: null } } } });
        if (!user || user.status !== "ACTIVE" || user.deletedAt) return;
        const roles = databaseRolesToAppRoles(user.roleAssignments.map((item) => item.role));
        await validateMonitorViewerAccess({ roles, userId: viewer.userId, contestSessionId });
        if (connections.get(viewer.id) === viewer && viewer.viewer?.contestSessionId === contestSessionId) {
          send(viewer, { type: "presentation-focus", ...focus, focusSeq });
        }
      } catch { /* Revoked/unassigned viewers must not receive focus metadata. */ }
    }));
  }

  function schedulePresentationFocusRefresh(contestSessionId: string): Promise<void> {
    const refresh = (focusRefreshes.get(contestSessionId) ?? Promise.resolve()).then(() =>
      refreshPresentationFocusInner(contestSessionId),
    );
    focusRefreshes.set(contestSessionId, refresh);
    void refresh.finally(() => {
      if (focusRefreshes.get(contestSessionId) === refresh) focusRefreshes.delete(contestSessionId);
    });
    return refresh;
  }

  registerSignalingPresentationFocusRefresh(schedulePresentationFocusRefresh);

  function forwardPeerSignal(
    connection: Connection,
    type: "offer" | "answer" | "ice-candidate",
    message: Record<string, unknown>,
  ) {
    const targetConnectionId = asString(message.targetConnectionId);
    const target = targetConnectionId ? connections.get(targetConnectionId) : undefined;
    if (!target || !relationshipAllowed(connection, target)) {
      const reason = !target ? "stale_target" : "relationship_denied";
      logSignaling("signal-dropped", connection, {
        signalType: type,
        targetConnectionId,
        reason,
        viewerKind: connection.viewer?.kind ?? null,
      });
      send(connection, { type: "signal-dropped", signalType: type, targetConnectionId, reason });
      return;
    }
    const publisher = connection.publisher ? connection : target;
    const viewer = connection.viewer ? connection : target;
    const negotiation = negotiations.get(publisher.id, viewer.id);
    const id = asString(message.negotiationId);
    // Legacy tabs may omit IDs; upgraded tabs must supply the exact active ID.
    if (!negotiation || (connection.protocolVersion >= 2 ? id !== negotiation.id : Boolean(id && id !== negotiation.id))) return;
    if (connection.protocolVersion >= 2 && message.focusToken !== negotiation.focusToken) return;
    const payload = message.payload;
    if (!payload || typeof payload !== "object") throw new Error("Payload signaling không hợp lệ.");
    send(target, {
      type,
      sourceConnectionId: connection.id,
      negotiationId: negotiation.id,
      focusToken: negotiation.focusToken,
      payload,
      sessionId: connection.publisher?.sessionId ?? target.publisher?.sessionId,
      slot: connection.publisher?.slot ?? target.publisher?.slot,
      participantId: connection.publisher?.participantId ?? target.publisher?.participantId,
      participantName: connection.publisher?.participantName ?? target.publisher?.participantName,
    });
  }

  function relationshipAllowed(sender: Connection, target: Connection) {
    if (sender.publisher && target.viewer) {
      return viewerWantsPublisherMedia(target.viewer, sender.publisher);
    }
    if (sender.viewer && target.publisher) {
      return viewerWantsPublisherMedia(sender.viewer, target.publisher);
    }
    return false;
  }

  function mapPublisherSessions(
    sessions: Awaited<ReturnType<typeof listLivePublisherSessions>>,
    registrationId: string,
  ) {
    return sessions.map((session) => ({
      registrationId,
      sessionId: session.id,
      publisherConnectionId: publisherConnectionBySession.get(session.id) ?? null,
      slot: session.slot,
      participantId: session.participantId,
      participantName:
        session.participant.profile?.fullName || session.participant.name || session.participant.email,
      status: session.status.toLowerCase(),
      startedAt: session.startedAt.toISOString(),
    }));
  }

  async function onMessage(connection: Connection, data: RawData) {
    const message = parseMessage(data);
    if (!message) {
      send(connection, { type: "error", message: "Dữ liệu signaling không hợp lệ." });
      return;
    }
    const type = asString(message.type, 64);
    try {
      if (type === "publisher-register") {
        if (connection.viewer) throw new Error("Kết nối đang ở chế độ theo dõi.");
        if (asSourceKind(message.sourceKind) === "camera") {
          await registerCameraPublisher(connection, message);
          return;
        }
        connection.protocolVersion = message.protocolVersion === 2 ? 2 : 1;
        const contestSessionId = asString(message.contestSessionId);
        if (!contestSessionId) throw new Error("Thiếu phiên thi.");
        const session = await acquirePublisherSlot({
          userId: connection.userId,
          contestSessionId,
          connectionId: connection.id,
          resumeSessionId: asString(message.resumeSessionId) || undefined,
        });
        if (connections.get(connection.id) !== connection) {
          await endPublisherSession(session.id, connection.id, "DISCONNECTED");
          return;
        }
        const oldConnectionId = publisherConnectionBySession.get(session.id);
        const timer = releaseTimers.get(session.id);
        if (timer) clearTimeout(timer);
        releaseTimers.delete(session.id);
        connection.publisher = {
          sessionId: session.id,
          contestSessionId: session.contestSessionId,
          registrationId: session.registrationId,
          participantId: session.participantId,
          slot: session.slot,
          participantName: session.participantName,
          startedAt: session.startedAt.toISOString(),
          sourceKind: "screen",
          micEnabled: false,
          ready: false,
        };
        logSignaling("role", connection, {
          publisherSessionId: session.id,
          registrationId: session.registrationId,
        });
        publisherConnectionBySession.set(session.id, connection.id);
        if (oldConnectionId && oldConnectionId !== connection.id) {
          // Replacement registration owns the session immediately; waiting for
          // the old socket's close event would block the single-flight registry.
          negotiations.removePublisher(oldConnectionId);
          const old = connections.get(oldConnectionId);
          if (old) old.ws.close(4001, "Kết nối mới đã thay thế kết nối cũ.");
        }
        send(connection, {
          type: "publisher-registered",
          sessionId: session.id,
          slot: session.slot,
          participantName: session.participantName,
        });
        broadcastPublisher(connection.publisher, "connecting");
        for (const viewer of viewersFor(connection.publisher)) {
          requestPublisherOffer(connection, viewer);
        }
        return;
      }

      if (type === "publisher-ready") {
        if (!connection.publisher) throw new Error("Luồng chia sẻ chưa được đăng ký.");
        if (connection.publisher.sourceKind === "camera") {
          const camera = cameraSessions.get(connection.publisher.sessionId);
          if (camera && camera.connectionId === connection.id) camera.status = "active";
        } else {
          await setPublisherStatus(connection.publisher.sessionId, connection.id, "ACTIVE");
        }
        broadcastPublisher(connection.publisher, "active");
        return;
      }

      if (type === "publisher-meta") {
        // Camera-only metadata: mic on/off and the candidate's "Sẵn sàng" flag.
        const publisher = connection.publisher;
        if (!publisher || publisher.sourceKind !== "camera") throw new Error("Chỉ luồng camera mới có metadata này.");
        const camera = cameraSessions.get(publisher.sessionId);
        if (!camera || camera.connectionId !== connection.id) throw new Error("Phiên camera không còn hiệu lực.");
        if (typeof message.micEnabled === "boolean") publisher.micEnabled = message.micEnabled;
        if (typeof message.ready === "boolean") {
          if (message.ready) {
            const screens = await listLivePublisherSessions(publisher.contestSessionId, publisher.registrationId);
            const screenActive = screens.some((item) => item.status === "ACTIVE");
            if (!canMarkDuelReady({ screenActive, cameraActive: camera.status === "active" })) {
              publisher.ready = false;
              broadcastPublisher(publisher, camera.status);
              send(connection, { type: "publisher-meta-ack", ready: false, micEnabled: publisher.micEnabled });
              throw new Error("Cần đang chia sẻ màn hình và bật webcam trước khi bấm Sẵn sàng.");
            }
          }
          publisher.ready = message.ready;
        }
        broadcastPublisher(publisher, camera.status);
        send(connection, { type: "publisher-meta-ack", ready: publisher.ready, micEnabled: publisher.micEnabled });
        return;
      }

      if (type === "publisher-stop") {
        await stopPublisher(connection, "STOPPED");
        send(connection, { type: "publisher-stopped" });
        return;
      }

      if (type === "publisher-heartbeat") {
        if (!connection.publisher) return;
        try {
          const heartbeatArgs = { userId: connection.userId, contestSessionId: connection.publisher.contestSessionId };
          if (connection.publisher.sourceKind === "camera") await validateDuelPublisherAccess(heartbeatArgs);
          else await validatePublisherAccess(heartbeatArgs);
        } catch (error) {
          await stopPublisher(connection, "STOPPED");
          send(connection, { type: "error", message: error instanceof Error ? error.message : "Phiên thi đã kết thúc." });
          connection.ws.close(4003, "Quyền chia sẻ đã kết thúc.");
          return;
        }
        if (connection.publisher.sourceKind === "screen") {
          await touchPublisherSession(connection.publisher.sessionId, connection.id);
        }
        return;
      }

      if (type === "viewer-join") {
        if (connection.publisher) throw new Error("Kết nối đang phát màn hình.");
        const contestSessionId = asString(message.contestSessionId);
        const registrationId = asString(message.registrationId) || asString(message.teamId);
        if (!registrationId) throw new Error("Thiếu hồ sơ dự thi.");
        const sourceKind = asSourceKind(message.sourceKind);
        const viewerAccess = {
          roles: connection.roles,
          userId: connection.userId,
          contestSessionId,
          registrationId,
        };
        // Camera viewers additionally need CK-V3 + BTC enablement + operator role; screens keep legacy rules.
        if (sourceKind === "camera") await validateDuelViewerAccess(viewerAccess);
        else {
          await assertRegistrationNotEmergencyHidden(contestSessionId, registrationId);
          await validateViewerAccess(viewerAccess);
        }
        if (connections.get(connection.id) !== connection) return;
        connection.protocolVersion = message.protocolVersion === 2 ? 2 : 1;
        if (connection.viewer) notifyPublishersViewerLeft(connection.id, connection.viewer);
        connection.viewer = { kind: "single", contestSessionId, registrationId, sourceKind,
          focusToken: asString(message.focusToken) || "legacy", preferredParticipantId: asString(message.preferredParticipantId), subscribeMedia: message.subscribeMedia !== false };
        logSignaling("role", connection, { viewerKind: "single", registrationId, sourceKind });
        if (sourceKind === "camera") {
          const cameras = cameraSnapshot(contestSessionId, registrationId);
          send(connection, { type: "viewer-snapshot", focusToken: connection.viewer.focusToken, publishers: cameras });
          for (const item of cameras) {
            const publisherConnectionId = publisherConnectionBySession.get(item.sessionId);
            const publisher = publisherConnectionId ? connections.get(publisherConnectionId) : undefined;
            if (publisher) requestPublisherOffer(publisher, connection);
          }
          return;
        }
        const sessions = await listLivePublisherSessions(contestSessionId, registrationId);
        if (connections.get(connection.id) !== connection) return;
        send(connection, {
          type: "viewer-snapshot",
          focusToken: connection.viewer.focusToken,
          publishers: mapPublisherSessions(sessions, registrationId),
        });
        for (const session of sessions) {
          const publisherConnectionId = publisherConnectionBySession.get(session.id);
          const publisher = publisherConnectionId ? connections.get(publisherConnectionId) : undefined;
          if (publisher) requestPublisherOffer(publisher, connection);
        }
        return;
      }

      if (type === "offer" || type === "answer" || type === "ice-candidate") {
        forwardPeerSignal(connection, type, message);
        return;
      }

      if (type === "viewer-join-monitor") {
        if (connection.publisher) throw new Error("Kết nối đang phát màn hình.");
        const contestSessionId = asString(message.contestSessionId);
        if (!contestSessionId) throw new Error("Thiếu phiên thi.");
        await validateMonitorViewerAccess({
          roles: connection.roles,
          userId: connection.userId,
          contestSessionId,
        });
        const mediaRegistrationId = asString(message.mediaRegistrationId) || null;
        if (mediaRegistrationId && message.subscribeMedia !== false) {
          await assertRegistrationNotEmergencyHidden(contestSessionId, mediaRegistrationId);
          await listLivePublisherSessions(contestSessionId, mediaRegistrationId);
        }
        if (connections.get(connection.id) !== connection) return;
        connection.protocolVersion = message.protocolVersion === 2 ? 2 : 1;
        if (connection.viewer) notifyPublishersViewerLeft(connection.id, connection.viewer);
        connection.viewer = { kind: "monitor", contestSessionId, mediaRegistrationId, sourceKind: "screen",
          focusToken: asString(message.focusToken) || "legacy", preferredParticipantId: asString(message.preferredParticipantId), subscribeMedia: message.subscribeMedia !== false && Boolean(mediaRegistrationId) };
        logSignaling("role", connection, { viewerKind: "monitor", mediaRegistrationId });
        const sessions = await listLivePublisherSessionsForMonitor(contestSessionId);
        if (connections.get(connection.id) !== connection) return;
        send(connection, {
          type: "viewer-snapshot",
          focusToken: connection.viewer.focusToken,
          publishers: sessions.map((session) => ({
            registrationId: session.registrationId,
            sessionId: session.id,
            publisherConnectionId: publisherConnectionBySession.get(session.id) ?? null,
            slot: session.slot,
            participantId: session.participantId,
            participantName:
              session.participant.profile?.fullName || session.participant.name || session.participant.email,
            status: session.status.toLowerCase(),
            startedAt: session.startedAt.toISOString(),
          })),
        });
        for (const session of sessions) {
          const publisherConnectionId = publisherConnectionBySession.get(session.id);
          const publisher = publisherConnectionId ? connections.get(publisherConnectionId) : undefined;
          if (publisher?.publisher && viewerWantsPublisherMedia(connection.viewer, publisher.publisher)) {
            requestPublisherOffer(publisher, connection);
          }
        }
        return;
      }

      if (type === "viewer-set-focus") {
        const old = connection.viewer;
        if (!old) throw new Error("Chưa tham gia với tư cách viewer.");
        const registrationId = asString(message.registrationId) || null;
        if (old.kind === "single" && registrationId !== old.registrationId) throw new Error("Single viewer không được đổi hồ sơ.");
        const focusToken = asString(message.focusToken) || "legacy";
        const preferredParticipantId = asString(message.preferredParticipantId);
        const subscribeMedia = message.subscribeMedia !== false && Boolean(registrationId);
        if (old.focusToken === focusToken && old.preferredParticipantId === preferredParticipantId && old.subscribeMedia === subscribeMedia &&
          (old.kind === "single" ? old.registrationId : old.mediaRegistrationId) === registrationId) return;
        // Unsubscribe A while the old relationship still exists. Do not expose B
        // until its registration has passed the existing visibility checks.
        notifyPublishersViewerLeft(connection.id, old);
        old.subscribeMedia = false;
        if (registrationId && subscribeMedia) {
          await assertRegistrationNotEmergencyHidden(old.contestSessionId, registrationId);
          await listLivePublisherSessions(old.contestSessionId, registrationId);
        }
        if (connections.get(connection.id) !== connection || connection.viewer !== old) return;
        connection.viewer = old.kind === "monitor"
          ? { ...old, mediaRegistrationId: registrationId, focusToken, preferredParticipantId, subscribeMedia }
          : { ...old, focusToken, preferredParticipantId, subscribeMedia };
        requestFocusedPublisherOffers(connection);
        return;
      }

      if (type === "viewer-request-offer") {
        if (!connection.viewer) throw new Error("Chưa tham gia với tư cách viewer.");
        if (connection.protocolVersion >= 2 && message.focusToken !== connection.viewer.focusToken) return;
        requestFocusedPublisherOffers(connection, asString(message.restartNegotiationId) || undefined);
        return;
      }

      if (type === "publisher-peer-connected") {
        if (!connection.publisher) return;
        const entry = negotiations.get(connection.id, asString(message.targetConnectionId));
        if (entry && entry.id === message.negotiationId) entry.connected = true;
        return;
      }

      if (type === "presentation-focus-refresh") {
        // Notification only: presentation mutations remain in the existing HTTP action.
        const user = await prisma.user.findUnique({ where: { id: connection.userId }, include: { roleAssignments: { where: { revokedAt: null } } } });
        const roles = user ? databaseRolesToAppRoles(user.roleAssignments.map((item) => item.role)) : [];
        if (!user || user.status !== "ACTIVE" || user.deletedAt || !hasPermission(roles, "operations:control")) throw new Error("Không có quyền cập nhật focus.");
        const contestSessionId = asString(message.contestSessionId);
        if (!contestSessionId) throw new Error("Thiếu phiên thi.");
        try {
          await schedulePresentationFocusRefresh(contestSessionId);
        } catch { /* refreshPresentationFocusInner logs via detachAsync when needed */ }
        send(connection, { type: "presentation-focus-refreshed", contestSessionId });
        return;
      }

      if (type === "viewer-left") {
        const viewer = connection.viewer;
        connection.viewer = undefined;
        if (viewer) notifyPublishersViewerLeft(connection.id, viewer);
        return;
      }

      throw new Error("Loại signaling không được hỗ trợ.");
    } catch (error) {
      send(connection, { type: "error", message: error instanceof Error ? error.message : "Không xử lý được signaling." });
    }
  }

  function handleConnection(ws: WebSocket, auth: { userId: string; roles: Role[] }) {
    const connection: Connection = {
      id: randomUUID(),
      ws,
      userId: auth.userId,
      roles: auth.roles,
      alive: true,
      protocolVersion: 1,
      controlChain: Promise.resolve(),
    };
    connections.set(connection.id, connection);
    logSignaling("connected", connection);
    send(connection, { type: "connected", connectionId: connection.id, replicaId });
    ws.on("pong", () => {
      connection.alive = true;
    });
    ws.on("error", (error) => {
      logSignaling("signal-dropped", connection, {
        reason: error instanceof Error ? error.message : "ws-error",
      });
      try {
        ws.close();
      } catch {
        /* socket may already be closed */
      }
    });
    ws.on("message", (data) => {
      const type = parseMessage(data)?.type;
      if (type === "offer" || type === "answer" || type === "ice-candidate") {
        detachAsync(onMessage(connection, data), "webrtc-message");
        return;
      }
      connection.controlChain = connection.controlChain
        .then(async () => {
          if (connections.get(connection.id) === connection) await onMessage(connection, data);
        })
        .catch((error) => {
          send(connection, {
            type: "error",
            message: error instanceof Error ? error.message : "Không xử lý được signaling.",
          });
        });
    });
    ws.on("close", () => {
      logSignaling("disconnected", connection);
      const disconnectedViewer = connection.viewer;
      const disconnectedViewerId = connection.id;
      connections.delete(connection.id);
      negotiations.removePublisher(connection.id);
      if (disconnectedViewer) {
        notifyPublishersViewerLeft(disconnectedViewerId, disconnectedViewer);
      }
      if (connection.publisher) {
        const publisher = connection.publisher;
        if (publisherConnectionBySession.get(publisher.sessionId) !== connection.id) return;
        if (publisher.sourceKind === "camera") {
          const camera = cameraSessions.get(publisher.sessionId);
          if (camera && camera.connectionId === connection.id) camera.status = "reconnecting";
          publisher.ready = false;
        } else {
          detachAsync(setPublisherStatus(publisher.sessionId, connection.id, "RECONNECTING"), "publisher-reconnecting");
        }
        broadcastPublisher(publisher, "reconnecting");
        const timer = setTimeout(
          () => detachAsync(stopPublisher(connection, "DISCONNECTED"), "publisher-disconnect-grace"),
          env.LIVE_SCREEN_DISCONNECT_GRACE_SECONDS * 1_000,
        );
        releaseTimers.set(publisher.sessionId, timer);
      }
    });
  }

  const heartbeat = setInterval(() => {
    for (const connection of connections.values()) {
      if (!connection.alive) {
        connection.ws.terminate();
        continue;
      }
      connection.alive = false;
      connection.ws.ping();
    }
  }, 30_000);
  let authorizationSweepRunning = false;
  const authorizationSweep = setInterval(() => {
    if (authorizationSweepRunning) return;
    authorizationSweepRunning = true;
    void (async () => {
      for (const connection of [...connections.values()]) {
        try {
          if (connection.publisher) {
            const sweepArgs = {
              userId: connection.userId,
              contestSessionId: connection.publisher.contestSessionId,
            };
            // Disabling Live Duel (or leaving CK-V3) revokes camera publish rights within one sweep.
            if (connection.publisher.sourceKind === "camera") await validateDuelPublisherAccess(sweepArgs);
            else await validatePublisherAccess(sweepArgs);
          } else if (connection.viewer) {
            const user = await prisma.user.findUnique({
              where: { id: connection.userId },
              include: { roleAssignments: { where: { revokedAt: null } } },
            });
            if (!user || user.status !== "ACTIVE" || user.deletedAt) throw new Error("Tài khoản không còn quyền truy cập.");
            connection.roles = databaseRolesToAppRoles(user.roleAssignments.map((item) => item.role));
            if (connection.viewer.kind === "monitor") {
              await validateMonitorViewerAccess({
                roles: connection.roles,
                userId: connection.userId,
                contestSessionId: connection.viewer.contestSessionId,
              });
            } else if (connection.viewer.sourceKind === "camera") {
              await validateDuelViewerAccess({
                roles: connection.roles,
                userId: connection.userId,
                contestSessionId: connection.viewer.contestSessionId,
                registrationId: connection.viewer.registrationId,
              });
            } else {
              await validateViewerAccess({
                roles: connection.roles,
                userId: connection.userId,
                contestSessionId: connection.viewer.contestSessionId,
                registrationId: connection.viewer.registrationId,
              });
            }
          }
        } catch (error) {
          if (connection.publisher) detachAsync(stopPublisher(connection, "STOPPED"), "auth-sweep-stop-publisher");
          send(connection, { type: "error", message: error instanceof Error ? error.message : "Quyền truy cập đã kết thúc." });
          connection.ws.close(4003, "Quyền truy cập đã kết thúc.");
        }
      }
    })().catch((error) => {
      console.error("[live-screen-signaling]", {
        event: "auth-sweep-failed",
        replicaId,
        message: error instanceof Error ? error.message : String(error),
      });
    }).finally(() => {
      authorizationSweepRunning = false;
    });
  }, 15_000);
  wss.on("close", () => {
    clearInterval(heartbeat);
    clearInterval(authorizationSweep);
  });
  params.server.on("close", () => wss.close());

  params.server.on("upgrade", async (request, socket, head) => {
    const pathname = new URL(request.url ?? "/", env.APP_URL).pathname;
    if (pathname !== "/api/live-screen/socket") {
      params.handleNextUpgrade(request, socket, head);
      return;
    }
    try {
      const origin = request.headers.origin;
      if (!origin || !allowedOrigins.has(origin)) throw new Error("Origin không được phép.");
      const headers = Object.fromEntries(
        Object.entries(request.headers)
          .filter((entry): entry is [string, string | string[]] => entry[1] !== undefined)
          .map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : value]),
      );
      const token = await getToken({
        req: { headers },
        secret: env.AUTH_SECRET,
        secureCookie: env.APP_URL.startsWith("https://"),
      });
      const userId = typeof token?.userId === "string" ? token.userId : "";
      if (!userId) throw new Error("Chưa đăng nhập.");
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { roleAssignments: { where: { revokedAt: null } } },
      });
      if (!user || user.status !== "ACTIVE" || user.deletedAt) throw new Error("Tài khoản không hợp lệ.");
      const roles = databaseRolesToAppRoles(user.roleAssignments.map((item) => item.role));
      wss.handleUpgrade(request, socket, head, (ws) => {
        handleConnection(ws, { userId, roles });
      });
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
    }
  });
}
