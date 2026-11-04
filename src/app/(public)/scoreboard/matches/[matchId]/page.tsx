import { notFound } from "next/navigation";
import { MatchDetailView } from "@/components/live/match-detail/match-detail-view";
import { PublicGroupSessionDetail } from "@/components/live/public/public-group-session-detail";
import { getPublicMatchDetail } from "@/server/services/public-match-service";
import { getPublicFinalsArenaPayload } from "@/server/services/public-finals-arena-service";
import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Chi tiết phiên thi" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{ team?: string }>;
}) {
  const { matchId } = await params;
  const { team: teamParam } = await searchParams;
  const competition = await getProductionCompetition();
  if (!competition?.settings.publicScoreboardEnabled) notFound();

  const match = await prisma.match.findFirst({
    where: { id: matchId, competitionId: competition.id, publicStatus: { not: "ARCHIVED" } },
    select: { format: true },
  });
  if (!match) notFound();

  if (match.format === "GROUP_RANKING") {
    const arena = await getPublicFinalsArenaPayload();
    if (!arena.enabled) notFound();
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <PublicGroupSessionDetail
          matchId={matchId}
          highlightFinalistId={teamParam ?? null}
          initialArena={arena}
        />
      </div>
    );
  }

  const detail = await getPublicMatchDetail(matchId);
  if (!detail) notFound();

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <MatchDetailView initialData={detail} />
    </div>
  );
}
