"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { PublicFinalsArenaPayload } from "@/types/public-finals-arena";
import { PublicTeamCard } from "@/components/live/public/public-team-card";
import { TournamentBracket, type PublicBracketData } from "@/components/live/tournament-bracket";
import { arenaGridColumns } from "@/server/domain/public-finals-arena";
import { cn } from "@/lib/utils";

const POLL_MS = 2500;

function SessionGrid({
  session,
  isCurrent,
  detailHref,
}: {
  session: PublicFinalsArenaPayload["sessions"][number];
  isCurrent: boolean;
  detailHref?: string | null;
}) {
  const activeCount = session.activeParticipants.length;
  const columns = arenaGridColumns(activeCount);
  const cardSize =
    session.roundOrder === 3 ? "large" : session.roundOrder === 2 ? "large" : "default";

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{session.roundLabel}</h2>
          <p className="text-sm text-slate-600">
            {session.code}
            {session.presentationTeamName ? ` · Pitch: ${session.presentationTeamName}` : ""}
          </p>
        </div>
        {isCurrent ? (
          <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold uppercase text-white">Phiên hiện tại</span>
        ) : null}
      </div>

      <div
        className="grid gap-3 sm:gap-4"
        style={{ gridTemplateColumns: `repeat(${Math.min(columns, 4)}, minmax(0, 1fr))` }}
      >
        {session.activeParticipants.map((participant) => (
          <PublicTeamCard
            key={participant.finalistId}
            participant={participant}
            timers={session.timers}
            size={cardSize}
            detailHref={detailHref}
            highlight={
              session.presentationTeamName != null &&
              participant.name === session.presentationTeamName
            }
          />
        ))}
      </div>

      {session.honouredParticipants.length > 0 ? (
        <details className="group rounded-2xl border border-slate-200 bg-slate-50/80 open:bg-white">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-semibold text-slate-700">
            <span>Đội đã vinh danh / dừng cuộc chơi ({session.honouredParticipants.length})</span>
            <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
          </summary>
          <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-4">
            {session.honouredParticipants.map((participant) => (
              <PublicTeamCard
                key={participant.finalistId}
                participant={participant}
                timers={session.timers}
                size="compact"
                detailHref={detailHref}
              />
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

export function PublicFinalsArenaView({
  initialData,
  pollPublicApi = true,
  pollUrl = "/api/public/finals-arena",
  detailHref = undefined,
}: {
  initialData: PublicFinalsArenaPayload;
  pollPublicApi?: boolean;
  pollUrl?: string;
  /** `null` disables card links (rehearsal internal). */
  detailHref?: string | null;
}) {
  const [polledData, setPolledData] = useState(initialData);
  const data = pollPublicApi ? polledData : initialData;

  useEffect(() => {
    if (!pollPublicApi) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch(pollUrl, { cache: "no-store" });
        if (response.ok && active) setPolledData((await response.json()) as PublicFinalsArenaPayload);
      } catch {
        // keep last payload
      }
    };
    const timer = window.setInterval(refresh, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [initialData, pollPublicApi, pollUrl]);

  if (!data.enabled) {
    return <p className="rounded-2xl border bg-white p-5">Bảng đấu chưa được mở công khai.</p>;
  }

  const legacyData: PublicBracketData = {
    enabled: true,
    updatedAt: data.updatedAt,
    rounds: data.legacyRounds,
  };

  return (
    <div className="space-y-10 overflow-x-hidden">
      {data.livestream?.enabled && data.livestream.url ? (
        <section className="overflow-hidden rounded-3xl border bg-black shadow-lg">
          <div className="border-b border-white/10 px-4 py-3 text-sm font-semibold text-white">
            Phát trực tiếp chính thức
            {data.livestream.status === "LIVE" ? (
              <span className="ml-2 rounded bg-red-600 px-2 py-0.5 text-xs">LIVE</span>
            ) : null}
          </div>
          <div className="aspect-video w-full">
            <iframe
              title="Livestream chính thức"
              src={data.livestream.url}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <p className="px-4 py-2 text-xs text-white/70">
            Không phát màn hình thí sinh qua WebRTC. Chỉ luồng chính thức của Ban Tổ chức.
          </p>
        </section>
      ) : null}

      {data.mode === "GROUP_RANKING" && data.sessions.length > 0 ? (
        <div className="space-y-12">
          {data.sessions.map((session) => (
            <SessionGrid
              key={session.id}
              session={session}
              isCurrent={data.currentSessionId === session.id}
              detailHref={detailHref}
            />
          ))}
        </div>
      ) : null}

      {data.legacyRounds.some((round) => round.matches.length > 0) ? (
        <section className={cn(data.mode === "GROUP_RANKING" && "border-t pt-10")}>
          <h2 className="mb-4 text-lg font-semibold text-slate-800">Bảng đấu loại trực tiếp (legacy)</h2>
          <TournamentBracket initialData={legacyData} />
        </section>
      ) : null}

      {data.mode === "HEAD_TO_HEAD" && data.sessions.length === 0 ? (
        <TournamentBracket initialData={legacyData} />
      ) : null}
    </div>
  );
}
