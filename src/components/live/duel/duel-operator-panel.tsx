"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { MonitorPlay, Power, Send, Tv } from "lucide-react";
import { Badge, Card } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { DuelCanvas, SIGNAL_COLOR, SIGNAL_TEXT, SourceVideo, sourceSignal } from "@/components/live/duel/duel-canvas";
import { useDuelContext } from "@/components/live/duel/duel-stage-client";
import { useDuelSnapshot, useDuelViewers } from "@/components/live/duel/use-duel-sources";
import type { LiveDuelSourceViewer } from "@/lib/live-duel-source-viewer";
import {
  saveLiveDuelPreviewAction,
  setLiveDuelEnabledAction,
  setLiveDuelStandbyAction,
  takeLiveDuelToProgramAction,
  type LiveDuelActionResult,
} from "@/server/actions/live-duel-actions";
import {
  DEFAULT_DUEL_SCENE,
  DUEL_CAMERA_SIZES,
  DUEL_CORNERS,
  STANDBY_DUEL_SCENE,
  sameDuelScene,
  type DuelCameraConfig,
  type DuelCorner,
  type DuelLayout,
  type DuelScene,
  type DuelSide,
} from "@/server/domain/live-duel";
import type { DuelContext } from "@/server/services/live-duel-service";

const LAYOUT_OPTIONS: { layout: DuelLayout; label: string }[] = [
  { layout: "DUEL", label: "Duel (2 đội)" },
  { layout: "FOCUS_A", label: "Focus A" },
  { layout: "FOCUS_B", label: "Focus B" },
  { layout: "FULLSCREEN_A", label: "Toàn màn hình A" },
  { layout: "FULLSCREEN_B", label: "Toàn màn hình B" },
  { layout: "STANDBY", label: "Màn hình chờ" },
];

const CORNER_LABEL: Record<DuelCorner, string> = {
  TOP_LEFT: "Trên trái",
  TOP_RIGHT: "Trên phải",
  BOTTOM_LEFT: "Dưới trái",
  BOTTOM_RIGHT: "Dưới phải",
};

function SourceTile({ title, viewer }: { title: string; viewer: LiveDuelSourceViewer | null }) {
  const snapshot = useDuelSnapshot(viewer);
  const signal = sourceSignal(snapshot);
  return (
    <div className="rounded-xl border bg-white p-2" data-testid="duel-source-tile" data-signal={signal}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="truncate text-xs font-semibold">{title}</p>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs" data-testid="duel-source-signal">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: SIGNAL_COLOR[signal] }} />
          {SIGNAL_TEXT[signal]}
        </span>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <SourceVideo viewer={viewer} className="absolute inset-0 h-full w-full object-contain" />
        {signal !== "live" ? (
          <p className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">{SIGNAL_TEXT[signal]}</p>
        ) : null}
      </div>
      <p className="mt-1 truncate text-[11px] text-slate-500">{snapshot.participantName || "—"}</p>
    </div>
  );
}

function TeamReadiness({
  label,
  name,
  screen,
  camera,
}: {
  label: string;
  name: string;
  screen: LiveDuelSourceViewer | null;
  camera: LiveDuelSourceViewer | null;
}) {
  const screenSnap = useDuelSnapshot(screen);
  const cameraSnap = useDuelSnapshot(camera);
  const screenOk = screenSnap.status === "active" && screenSnap.mediaReady;
  const cameraOk = cameraSnap.status === "active" && cameraSnap.mediaReady;
  const ready = (cameraSnap.ready || screenSnap.ready) && screenOk && cameraOk;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" data-testid={`duel-readiness-${label}`} data-ready={ready}>
      <strong>
        {label} · {name}
      </strong>
      <Badge tone={screenOk ? "green" : "red"}>Màn hình {screenOk ? "OK" : "chưa có"}</Badge>
      <Badge tone={cameraOk ? "green" : "red"}>Webcam {cameraOk ? "OK" : "chưa có"}</Badge>
      <Badge tone={ready ? "green" : "slate"}>{ready ? "Đã sẵn sàng" : "Chưa sẵn sàng"}</Badge>
    </div>
  );
}

export function DuelOperatorPanel({
  matchId,
  initialContext,
  stageHref,
  canEnable,
}: {
  matchId: string;
  initialContext: DuelContext;
  stageHref: string;
  canEnable: boolean;
}) {
  const [polled, setContext] = useDuelContext(matchId);
  const context = polled ?? initialContext;
  const [draft, setDraft] = useState<DuelScene>(initialContext.previewScene);
  const dirtyRef = useRef(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const enabled = context.eligible && context.enabled;
  const teamA = context.teams.find((team) => team.side === "A") ?? null;
  const teamB = context.teams.find((team) => team.side === "B") ?? null;
  const viewers = useDuelViewers({
    contestSessionId: matchId,
    registrationA: teamA?.registrationId ?? null,
    registrationB: teamB?.registrationId ?? null,
    enabled,
  });

  useEffect(() => {
    if (!viewers) return;
    // The operator monitors all four sources continuously.
    for (const side of ["A", "B"] as const) {
      viewers[side].screen.setSubscribed(true);
      viewers[side].camera.setSubscribed(true);
    }
  }, [viewers]);

  const teams = useMemo(
    () => ({
      A: teamA ? { displayName: teamA.displayName, institution: teamA.institution } : undefined,
      B: teamB ? { displayName: teamB.displayName, institution: teamB.institution } : undefined,
    }),
    [teamA, teamB],
  );

  const apply = useCallback(
    (result: LiveDuelActionResult, success?: string) => {
      if (result.ok) {
        setContext(result.context);
        setMessage(null);
        if (success) toast.success(success);
      } else {
        setMessage(result.message);
        toast.error(result.message);
      }
      return result.ok;
    },
    [setContext],
  );

  const updateDraft = useCallback((next: DuelScene) => {
    dirtyRef.current = true;
    setDraft(next);
  }, []);

  // Persist Preview shortly after edits so a reload (or a second operator) sees the same Preview.
  useEffect(() => {
    if (!dirtyRef.current || !enabled) return;
    const timer = setTimeout(() => {
      void saveLiveDuelPreviewAction({ matchId, scene: draft }).then((result) => {
        if (result.ok) dirtyRef.current = false;
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [draft, enabled, matchId]);

  const setCamera = (side: DuelSide, patch: Partial<DuelCameraConfig>) => {
    const key = side === "A" ? "cameraA" : "cameraB";
    updateDraft({ ...draft, [key]: { ...draft[key], ...patch } });
  };

  const toggleEnabled = () => {
    const next = !context.enabled;
    if (
      !context.isRehearsal &&
      next &&
      !window.confirm("Bật Live Duel cho phiên THẬT (production)? Thí sinh sẽ thấy phần bật webcam.")
    ) {
      return;
    }
    startTransition(async () => {
      apply(
        await setLiveDuelEnabledAction({ matchId, enabled: next }),
        next ? "Đã bật Live Duel." : "Đã tắt Live Duel và đưa Stage về màn hình chờ.",
      );
    });
  };

  const takeToProgram = () => {
    startTransition(async () => {
      const saved = await saveLiveDuelPreviewAction({ matchId, scene: draft });
      if (!apply(saved)) return;
      dirtyRef.current = false;
      apply(
        await takeLiveDuelToProgramAction({ matchId, expectedProgramVersion: context.programVersion }),
        "Đã đưa Preview lên màn hình sân khấu.",
      );
    });
  };

  const standby = () => {
    startTransition(async () => {
      apply(await setLiveDuelStandbyAction({ matchId }), "Stage đã về màn hình chờ.");
    });
  };

  if (!context.eligible) {
    return (
      <Card>
        <p className="font-semibold">Live Duel chỉ dành cho phiên CK-V3 (Top 2) có đúng 2 đội.</p>
        <p className="mt-1 text-sm text-slate-600">Phiên này không đủ điều kiện nên chức năng bị khóa.</p>
      </Card>
    );
  }

  const programIsDraft = sameDuelScene(context.programScene, draft);
  const programStandby = context.programScene.layout === "STANDBY";

  return (
    <div className="space-y-5" data-testid="duel-operator">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">Live Duel · {context.matchCode}</h2>
            <Badge tone={context.isRehearsal ? "gold" : "blue"}>{context.isRehearsal ? "REHEARSAL" : "PRODUCTION"}</Badge>
            <Badge tone={enabled ? "green" : "slate"} data-testid="duel-enabled-badge">
              {enabled ? "Đang bật" : "Đang tắt"}
            </Badge>
            <Badge tone={programStandby ? "slate" : "red"} data-testid="duel-program-badge">
              Program: {programStandby ? "Màn hình chờ" : context.programScene.layout}
            </Badge>
            <span className="text-xs text-slate-500" data-testid="duel-program-version">
              v{context.programVersion}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a className="inline-flex" href={stageHref} target="_blank" rel="noreferrer">
              <Button type="button" variant="outline" size="sm">
                <Tv className="h-4 w-4" /> Mở Stage
              </Button>
            </a>
            <Button
              type="button"
              size="sm"
              variant={enabled ? "destructive" : "primary"}
              onClick={toggleEnabled}
              disabled={pending || !canEnable}
              title={canEnable ? undefined : "Chỉ ADMIN/SUPER_ADMIN được bật Live Duel cho phiên thật"}
              data-testid="duel-toggle-enabled"
            >
              <Power className="h-4 w-4" /> {enabled ? "Tắt Live Duel" : "Bật Live Duel"}
            </Button>
          </div>
        </div>
        {message ? (
          <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700" role="alert" data-testid="duel-error">
            {message}
          </p>
        ) : null}
        <p className="mt-3 text-xs text-slate-500">
          Live Duel không ảnh hưởng đồng hồ, điểm, phase hay kết quả. Hình ảnh chỉ lên Stage khi bạn bấm “Đưa lên màn hình”.
        </p>
      </Card>

      <Card data-testid="duel-lineup">
        <p className="mb-2 text-sm font-semibold">Đội tham gia CK-V3</p>
        {context.teams.length === 2 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {context.teams.map((team) => (
              <div
                key={team.side}
                className="rounded-xl border-2 bg-white p-3"
                style={{ borderColor: team.side === "A" ? "#4285f4" : "#db4437" }}
                data-testid={`duel-lineup-${team.side}`}
              >
                <p className="text-xs font-semibold text-slate-500">Đội {team.side}</p>
                <p className="text-base font-bold text-slate-900">{team.displayName}</p>
                <p className="text-xs text-slate-600">
                  Seed {team.seed ?? "—"}
                  {team.institution ? ` · ${team.institution}` : ""}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-amber-800">
            Chưa có đúng 2 đội trên phiên CK-V3. Sau khi BTC <strong>chốt</strong> kết quả CK-V2 (và công bố nếu cần), hai đội
            thắng sẽ được gán tự động — Live Duel vẫn <strong>tắt</strong> cho đến khi BTC bật thủ công.
          </p>
        )}
      </Card>

      {!enabled ? (
        <Card>
          <p className="text-sm text-slate-700">
            Live Duel đang tắt cho phiên này. Bấm <strong>Bật Live Duel</strong> để thí sinh có thể bật webcam và để bạn điều
            khiển Preview/Program. Khi tắt, Stage luôn ở màn hình chờ.
          </p>
        </Card>
      ) : (
        <>
          <Card>
            <p className="mb-2 text-sm font-semibold">Giám sát 4 nguồn</p>
            <div className="mb-3 space-y-1">
              <TeamReadiness label="A" name={teamA?.displayName ?? "—"} screen={viewers?.A.screen ?? null} camera={viewers?.A.camera ?? null} />
              <TeamReadiness label="B" name={teamB?.displayName ?? "—"} screen={viewers?.B.screen ?? null} camera={viewers?.B.camera ?? null} />
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SourceTile title={`A · Màn hình · ${teamA?.displayName ?? ""}`} viewer={viewers?.A.screen ?? null} />
              <SourceTile title={`A · Webcam · ${teamA?.displayName ?? ""}`} viewer={viewers?.A.camera ?? null} />
              <SourceTile title={`B · Màn hình · ${teamB?.displayName ?? ""}`} viewer={viewers?.B.screen ?? null} />
              <SourceTile title={`B · Webcam · ${teamB?.displayName ?? ""}`} viewer={viewers?.B.camera ?? null} />
            </div>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">
                  <MonitorPlay className="mr-1 inline h-4 w-4" aria-hidden /> PREVIEW (chưa lên sân khấu)
                </p>
                {programIsDraft ? <Badge tone="green">Trùng Program</Badge> : <Badge tone="gold">Khác Program</Badge>}
              </div>
              <DuelCanvas
                scene={draft}
                teams={teams}
                viewers={viewers}
                isRehearsal={context.isRehearsal}
                variant="monitor"
                testId="duel-preview-canvas"
                className="rounded-xl border"
                matchId={context.matchId}
                matchStatus={context.matchStatus}
              />
            </Card>
            <Card>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">
                  <Tv className="mr-1 inline h-4 w-4" aria-hidden /> PROGRAM (đang lên sân khấu)
                </p>
                <Badge tone="red">LIVE</Badge>
              </div>
              <DuelCanvas
                scene={context.programScene}
                teams={teams}
                viewers={viewers}
                isRehearsal={context.isRehearsal}
                variant="monitor"
                testId="duel-program-canvas"
                className="rounded-xl border ring-2 ring-red-500"
                matchId={context.matchId}
                matchStatus={context.matchStatus}
              />
            </Card>
          </div>

          <Card>
            <p className="mb-2 text-sm font-semibold">Bố cục Preview</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Bố cục">
              {LAYOUT_OPTIONS.map((option) => (
                <Button
                  key={option.layout}
                  type="button"
                  size="sm"
                  variant={draft.layout === option.layout ? "primary" : "outline"}
                  onClick={() => updateDraft({ ...draft, layout: option.layout })}
                  data-testid={`duel-layout-${option.layout}`}
                  aria-pressed={draft.layout === option.layout}
                >
                  {option.label}
                </Button>
              ))}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(["A", "B"] as const).map((side) => {
                const config = side === "A" ? draft.cameraA : draft.cameraB;
                return (
                  <div key={side} className="rounded-xl border p-3 text-sm">
                    <p className="mb-2 font-semibold">Webcam đội {side}</p>
                    <label className="mb-2 flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={config.visible}
                        onChange={(event) => setCamera(side, { visible: event.target.checked })}
                        data-testid={`duel-camera-visible-${side}`}
                      />
                      Hiện webcam
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <label>
                        <span className="mr-1 text-xs text-slate-500">Góc</span>
                        <select
                          className="rounded-lg border bg-white px-2 py-1"
                          value={config.corner}
                          onChange={(event) => setCamera(side, { corner: event.target.value as DuelCorner })}
                          data-testid={`duel-camera-corner-${side}`}
                        >
                          {DUEL_CORNERS.map((corner) => (
                            <option key={corner} value={corner}>
                              {CORNER_LABEL[corner]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className="mr-1 text-xs text-slate-500">Cỡ</span>
                        <select
                          className="rounded-lg border bg-white px-2 py-1"
                          value={config.size}
                          onChange={(event) => setCamera(side, { size: event.target.value as DuelCameraConfig["size"] })}
                          data-testid={`duel-camera-size-${side}`}
                        >
                          {DUEL_CAMERA_SIZES.map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button type="button" size="lg" onClick={takeToProgram} disabled={pending} data-testid="duel-take-program" variant="accent">
                <Send className="h-4 w-4" /> Đưa lên màn hình
              </Button>
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={standby}
                disabled={pending || programStandby}
                data-testid="duel-standby-btn"
              >
                Chuyển về màn hình chờ
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => updateDraft({ ...DEFAULT_DUEL_SCENE })} disabled={pending}>
                Đặt lại mặc định
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => updateDraft({ ...STANDBY_DUEL_SCENE })} disabled={pending}>
                Preview = màn hình chờ
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
