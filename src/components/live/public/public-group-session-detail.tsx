"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicFinalsArenaPayload } from "@/types/public-finals-arena";
import { PublicTeamCard } from "@/components/live/public/public-team-card";
import { matchStatusLabel } from "@/lib/status-labels";

const POLL_MS = 2500;

export function PublicGroupSessionDetail({
  matchId,
  highlightFinalistId,
  initialArena,
}: {
  matchId: string;
  highlightFinalistId?: string | null;
  initialArena: PublicFinalsArenaPayload;
}) {
  const [arena, setArena] = useState(initialArena);
  const session = arena.sessions.find((item) => item.id === matchId);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/public/finals-arena", { cache: "no-store" });
        if (response.ok && active) setArena((await response.json()) as PublicFinalsArenaPayload);
      } catch {
        // keep
      }
    };
    const timer = window.setInterval(refresh, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!session) {
    return <p className="rounded-2xl border bg-white p-6">Không tìm thấy phiên chung kết.</p>;
  }

  const all = [...session.activeParticipants, ...session.honouredParticipants];

  return (
    <div>
      <Link href="/scoreboard" className="text-sm font-medium text-slate-600 underline">
        ← Bảng đấu trực tiếp
      </Link>
      <header className="mt-6">
        <p className="text-sm font-bold uppercase tracking-wide text-slate-600">{session.roundLabel}</p>
        <h1 className="display mt-2 text-3xl">{session.code}</h1>
        <p className="mt-2 inline-flex rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold uppercase text-white">
          {matchStatusLabel(session.matchStatus)}
        </p>
      </header>
      <p className="mt-4 text-sm text-slate-600">
        Theo dõi trạng thái đội. Không có luồng màn hình nội bộ trên trang công khai.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {all.map((participant) => (
          <PublicTeamCard
            key={participant.finalistId}
            participant={participant}
            timers={session.timers}
            size={session.roundOrder >= 2 ? "large" : "default"}
            highlight={highlightFinalistId === participant.finalistId}
          />
        ))}
      </div>
    </div>
  );
}
