"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DuelCanvas } from "@/components/live/duel/duel-canvas";
import { useDuelViewers } from "@/components/live/duel/use-duel-sources";
import { STANDBY_DUEL_SCENE, layoutShowsSide, type DuelScene } from "@/server/domain/live-duel";
import type { DuelContext } from "@/server/services/live-duel-service";

const POLL_MS = 1_000;

/**
 * Polls the (staff-only) duel state ~1 s; keeps the last known state on transient errors.
 * `applyLocal` records an authoritative result (e.g. a server action response). Any poll that STARTED
 * before it is discarded, so a slow in-flight poll can never roll the operator back to a stale version.
 */
export function useDuelContext(matchId: string) {
  const [context, setContext] = useState<DuelContext | null>(null);
  const localAtRef = useRef(0);
  const applyLocal = useCallback((next: DuelContext) => {
    localAtRef.current = Date.now();
    setContext(next);
  }, []);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const startedAt = Date.now();
      try {
        const response = await fetch(`/api/live-duel/${encodeURIComponent(matchId)}/state`, { cache: "no-store" });
        if (response.ok && !cancelled) {
          const next = (await response.json()) as DuelContext;
          if (startedAt >= localAtRef.current) setContext(next);
        }
      } catch {
        /* keep the last Program scene; the stage never flashes an error to the audience */
      }
      if (!cancelled) timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [matchId]);
  return [context, applyLocal] as const;
}

/** Stage shows ONLY the Program scene and subscribes only to the sources that scene displays. */
export function DuelStageClient({ matchId }: { matchId: string }) {
  const [context] = useDuelContext(matchId);
  const enabled = Boolean(context?.eligible && context.enabled);
  const teamA = context?.teams.find((team) => team.side === "A") ?? null;
  const teamB = context?.teams.find((team) => team.side === "B") ?? null;
  const viewers = useDuelViewers({
    contestSessionId: matchId,
    registrationA: teamA?.registrationId ?? null,
    registrationB: teamB?.registrationId ?? null,
    enabled,
  });
  const scene: DuelScene = enabled && context ? context.programScene : STANDBY_DUEL_SCENE;

  useEffect(() => {
    if (!viewers) return;
    for (const side of ["A", "B"] as const) {
      const shown = layoutShowsSide(scene.layout, side);
      const camera = side === "A" ? scene.cameraA : scene.cameraB;
      viewers[side].screen.setSubscribed(shown);
      viewers[side].camera.setSubscribed(shown && camera.visible);
    }
  }, [viewers, scene]);

  const teams = useMemo(
    () => ({
      A: teamA ? { displayName: teamA.displayName, institution: teamA.institution } : undefined,
      B: teamB ? { displayName: teamB.displayName, institution: teamB.institution } : undefined,
    }),
    [teamA, teamB],
  );

  return (
    <main className="fixed inset-0 z-50 flex items-center justify-center bg-[#fffdfb] landing-grid">
      <div style={{ width: "min(100vw, calc(100vh * 16 / 9))" }} data-testid="duel-stage" data-program-version={context?.programVersion ?? 0}>
        <DuelCanvas
          scene={scene}
          teams={teams}
          viewers={viewers}
          isRehearsal={Boolean(context?.isRehearsal)}
          variant="stage"
          testId="duel-stage-canvas"
          matchId={matchId}
          matchStatus={context?.matchStatus}
        />
      </div>
    </main>
  );
}
