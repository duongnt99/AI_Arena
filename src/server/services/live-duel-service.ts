import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import type { Role } from "@/server/domain/permissions";
import {
  canControlDuelProgram,
  canEnableDuel,
  DEFAULT_DUEL_SCENE,
  DUEL_ROUND_CODE,
  duelSceneSchema,
  isDuelEligibleRound,
  parseDuelScene,
  STANDBY_DUEL_SCENE,
  type DuelScene,
  type DuelSide,
} from "@/server/domain/live-duel";
import { validatePublisherAccess, validateViewerAccess } from "@/server/services/live-screen-service";

export type DuelTeamInfo = {
  side: DuelSide;
  registrationId: string;
  finalistId: string;
  displayName: string;
  institution: string | null;
  seed: number | null;
};

export type DuelContext = {
  matchId: string;
  matchCode: string;
  matchStatus: string;
  competitionId: string;
  isRehearsal: boolean;
  rehearsalRunId: string | null;
  eligible: boolean;
  enabled: boolean;
  teams: DuelTeamInfo[];
  previewScene: DuelScene;
  programScene: DuelScene;
  programVersion: number;
  programUpdatedAt: string | null;
};

/**
 * Read the duel context for a match. Pure read: never mutates match state, timers, scores or publication.
 * Production and rehearsal are separated by the real match id (each competition owns distinct matches).
 */
export async function getDuelContext(matchId: string): Promise<DuelContext | null> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      code: true,
      status: true,
      format: true,
      qualificationCount: true,
      competitionId: true,
      competition: { select: { isRehearsal: true } },
      participants: {
        where: { status: "ACTIVE" },
        orderBy: { displayOrder: "asc" },
        select: {
          finalist: {
            select: { id: true, displayName: true, institutionPublic: true, seed: true, registrationId: true },
          },
        },
      },
      liveDuelSession: true,
    },
  });
  if (!match) return null;

  const eligible = isDuelEligibleRound({
    format: match.format,
    code: match.code,
    qualificationCount: match.qualificationCount,
    activeParticipantCount: match.participants.length,
  });
  const session = match.liveDuelSession;
  const teams: DuelTeamInfo[] = eligible
    ? match.participants.map((participant, index) => ({
        side: index === 0 ? "A" : "B",
        registrationId: participant.finalist.registrationId,
        finalistId: participant.finalist.id,
        displayName: participant.finalist.displayName,
        institution: participant.finalist.institutionPublic,
        seed: participant.finalist.seed,
      }))
    : [];
  const run = match.competition.isRehearsal
    ? await prisma.finalsRehearsalRun.findFirst({
        where: { competitionId: match.competitionId, status: "ACTIVE" },
        select: { id: true },
      })
    : null;

  return {
    matchId: match.id,
    matchCode: match.code,
    matchStatus: match.status,
    competitionId: match.competitionId,
    isRehearsal: match.competition.isRehearsal,
    rehearsalRunId: run?.id ?? null,
    eligible,
    enabled: Boolean(eligible && session?.enabled),
    teams,
    previewScene: parseDuelScene(session?.previewScene, DEFAULT_DUEL_SCENE),
    programScene: eligible && session?.enabled ? parseDuelScene(session.programScene, STANDBY_DUEL_SCENE) : STANDBY_DUEL_SCENE,
    programVersion: session?.programVersion ?? 0,
    programUpdatedAt: session?.programUpdatedAt?.toISOString() ?? null,
  };
}

/** Resolve the Top-2 session of a competition by its real round code (never a hardcoded match id). */
export async function findDuelMatchId(competitionId: string): Promise<string | null> {
  const match = await prisma.match.findFirst({
    where: { competitionId, code: DUEL_ROUND_CODE, format: "GROUP_RANKING" },
    select: { id: true },
  });
  return match?.id ?? null;
}

function assertOperator(roles: readonly Role[]) {
  if (!canControlDuelProgram(roles)) throw new Error("Bạn không có quyền điều khiển trình chiếu Top 2.");
}

async function requireOperableContext(matchId: string, roles: readonly Role[]) {
  assertOperator(roles);
  const context = await getDuelContext(matchId);
  if (!context) throw new Error("Không tìm thấy phiên thi.");
  if (!context.eligible) throw new Error("Chỉ phiên CK-V3 (Top 2) với đúng 2 đội mới dùng được Live Duel.");
  return context;
}

export async function setDuelEnabled(params: {
  matchId: string;
  enabled: boolean;
  userId: string;
  roles: readonly Role[];
}): Promise<DuelContext> {
  assertOperator(params.roles);
  const context = await getDuelContext(params.matchId);
  if (!context) throw new Error("Không tìm thấy phiên thi.");
  if (!canEnableDuel(params.roles, context.isRehearsal)) {
    throw new Error("Chỉ Admin mới được bật/tắt Live Duel cho trận thật.");
  }
  if (params.enabled && !context.eligible) {
    throw new Error("Chỉ phiên CK-V3 (Top 2) với đúng 2 đội mới dùng được Live Duel.");
  }
  const now = new Date();
  await prisma.liveDuelSession.upsert({
    where: { matchId: params.matchId },
    create: {
      matchId: params.matchId,
      competitionId: context.competitionId,
      enabled: params.enabled,
      enabledAt: params.enabled ? now : null,
      enabledById: params.enabled ? params.userId : null,
      previewScene: DEFAULT_DUEL_SCENE as unknown as Prisma.InputJsonValue,
      programScene: STANDBY_DUEL_SCENE as unknown as Prisma.InputJsonValue,
    },
    update: params.enabled
      ? { enabled: true, enabledAt: now, enabledById: params.userId }
      : {
          enabled: false,
          programScene: STANDBY_DUEL_SCENE as unknown as Prisma.InputJsonValue,
          programVersion: { increment: 1 },
          programUpdatedAt: now,
          programUpdatedById: params.userId,
        },
  });
  await writeAuditLog({
    actorUserId: params.userId,
    competitionId: context.competitionId,
    action: params.enabled ? "live_duel.enable" : "live_duel.disable",
    entityType: "Match",
    entityId: params.matchId,
    reason: `${params.enabled ? "Bật" : "Tắt"} Live Duel (${context.isRehearsal ? "REHEARSAL" : "PRODUCTION"})`,
  });
  return (await getDuelContext(params.matchId))!;
}

export async function saveDuelPreview(params: {
  matchId: string;
  scene: unknown;
  roles: readonly Role[];
}): Promise<DuelContext> {
  const scene = duelSceneSchema.parse(params.scene);
  const context = await requireOperableContext(params.matchId, params.roles);
  if (!context.enabled) throw new Error("Live Duel chưa được kích hoạt cho phiên này.");
  await prisma.liveDuelSession.update({
    where: { matchId: params.matchId },
    data: { previewScene: scene as unknown as Prisma.InputJsonValue },
  });
  return (await getDuelContext(params.matchId))!;
}

export async function takeDuelPreviewToProgram(params: {
  matchId: string;
  expectedProgramVersion?: number;
  userId: string;
  roles: readonly Role[];
}): Promise<DuelContext> {
  const context = await requireOperableContext(params.matchId, params.roles);
  if (!context.enabled) throw new Error("Live Duel chưa được kích hoạt cho phiên này.");
  const result = await prisma.liveDuelSession.updateMany({
    where: {
      matchId: params.matchId,
      enabled: true,
      ...(params.expectedProgramVersion !== undefined ? { programVersion: params.expectedProgramVersion } : {}),
    },
    data: {
      programScene: context.previewScene as unknown as Prisma.InputJsonValue,
      programVersion: { increment: 1 },
      programUpdatedAt: new Date(),
      programUpdatedById: params.userId,
    },
  });
  if (result.count === 0) {
    throw new Error("Program vừa được operator khác thay đổi. Hãy tải lại trạng thái rồi thử lại.");
  }
  await writeAuditLog({
    actorUserId: params.userId,
    competitionId: context.competitionId,
    action: "live_duel.program",
    entityType: "Match",
    entityId: params.matchId,
    reason: `Đưa lên màn hình: ${context.previewScene.layout} (${context.isRehearsal ? "REHEARSAL" : "PRODUCTION"})`,
  });
  return (await getDuelContext(params.matchId))!;
}

/** Emergency: always allowed for operators when a session exists; Standby never needs the optimistic check. */
export async function setDuelProgramStandby(params: {
  matchId: string;
  userId: string;
  roles: readonly Role[];
}): Promise<DuelContext> {
  assertOperator(params.roles);
  const result = await prisma.liveDuelSession.updateMany({
    where: { matchId: params.matchId },
    data: {
      programScene: STANDBY_DUEL_SCENE as unknown as Prisma.InputJsonValue,
      programVersion: { increment: 1 },
      programUpdatedAt: new Date(),
      programUpdatedById: params.userId,
    },
  });
  const context = await getDuelContext(params.matchId);
  if (!context) throw new Error("Không tìm thấy phiên thi.");
  if (result.count > 0) {
    await writeAuditLog({
      actorUserId: params.userId,
      competitionId: context.competitionId,
      action: "live_duel.standby",
      entityType: "Match",
      entityId: params.matchId,
      reason: `Chuyển về màn hình chờ (${context.isRehearsal ? "REHEARSAL" : "PRODUCTION"})`,
    });
  }
  return context;
}

/**
 * Camera publisher access = the existing screen-publish rules (team member, current match, live status)
 * AND eligible CK-V3 AND explicitly enabled by BTC. Used by signaling for sourceKind "camera".
 */
export async function validateDuelPublisherAccess(params: { userId: string; contestSessionId: string }) {
  const access = await validatePublisherAccess({ userId: params.userId, contestSessionId: params.contestSessionId });
  const context = await getDuelContext(params.contestSessionId);
  if (!context?.eligible) throw new Error("Phiên này không phải Chung kết tổng (CK-V3).");
  if (!context.enabled) throw new Error("Ban Tổ chức chưa kích hoạt trình chiếu đối kháng cho phiên này.");
  const team = context.teams.find((item) => item.registrationId === access.registration.id);
  if (!team) throw new Error("Bạn không thuộc một trong hai đội của trận Chung kết tổng.");
  return { ...access, context, team };
}

/** Operator/stage access to a team's camera: staff only (no judges), same visibility rules as screen. */
export async function validateDuelViewerAccess(params: {
  roles: Role[];
  userId: string;
  contestSessionId: string;
  registrationId: string;
}) {
  if (!canControlDuelProgram(params.roles)) throw new Error("Bạn không có quyền xem camera của đội thi.");
  const viewer = await validateViewerAccess(params);
  const context = await getDuelContext(params.contestSessionId);
  if (!context?.eligible) throw new Error("Phiên này không phải Chung kết tổng (CK-V3).");
  if (!context.enabled) throw new Error("Trình chiếu đối kháng chưa được kích hoạt cho phiên này.");
  return { ...viewer, context };
}

export type ParticipantDuelState = {
  eligible: boolean;
  enabled: boolean;
  isRehearsal: boolean;
  side: DuelSide | null;
  teamName: string | null;
};

/** What a candidate may know: whether duel is active for their own match and their own side only. */
export async function getParticipantDuelState(params: {
  userId: string;
  contestSessionId: string;
}): Promise<ParticipantDuelState> {
  const none: ParticipantDuelState = { eligible: false, enabled: false, isRehearsal: false, side: null, teamName: null };
  let registrationId: string;
  try {
    const access = await validatePublisherAccess({ userId: params.userId, contestSessionId: params.contestSessionId });
    registrationId = access.registration.id;
  } catch {
    return none;
  }
  const context = await getDuelContext(params.contestSessionId);
  if (!context?.eligible) return none;
  const team = context.teams.find((item) => item.registrationId === registrationId);
  if (!team) return none;
  return {
    eligible: true,
    enabled: context.enabled,
    isRehearsal: context.isRehearsal,
    side: team.side,
    teamName: team.displayName,
  };
}
