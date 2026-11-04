"use client";

import { useEffect, useState } from "react";
import { ParticipantScreenShare, type ShareStatus } from "@/components/live/participant-screen-share";
import { DuelBroadcastPanel } from "@/components/live/duel/duel-broadcast-panel";
import type { ParticipantDuelState } from "@/server/services/live-duel-service";

const POLL_MS = 5_000;

/**
 * Candidate-side live section. Always renders the existing screen share (unchanged for Top 8/Top 4 and for
 * CK-V3 while the Live Duel gate is OFF). Only when BTC has enabled Live Duel for the candidate's own
 * Top-2 match does the webcam panel appear.
 */
export function ParticipantLiveSection({
  contestSessionId,
  canShare,
}: {
  contestSessionId: string;
  canShare: boolean;
}) {
  const [duel, setDuel] = useState<ParticipantDuelState | null>(null);
  const [screenStatus, setScreenStatus] = useState<ShareStatus>("idle");
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const response = await fetch(`/api/live-duel/${encodeURIComponent(contestSessionId)}/participant-state`, {
          cache: "no-store",
        });
        if (!response.ok || cancelled) return;
        setDuel((await response.json()) as ParticipantDuelState);
      } catch {
        /* keep the previous state; the screen-share flow is independent */
      }
    };
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [contestSessionId]);

  const duelActive = Boolean(duel?.eligible && duel.enabled);

  return (
    <>
      <ParticipantScreenShare
        contestSessionId={contestSessionId}
        canShare={canShare}
        duelMode={duelActive}
        onStatusChange={setScreenStatus}
        onStreamChange={setScreenStream}
      />
      {duelActive && duel ? (
        <DuelBroadcastPanel
          contestSessionId={contestSessionId}
          teamName={duel.teamName}
          sideLabel={duel.side}
          isRehearsal={duel.isRehearsal}
          screenStatus={screenStatus}
          screenStream={screenStream}
        />
      ) : null}
    </>
  );
}
