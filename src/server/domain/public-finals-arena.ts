import type { FinalSessionRankingRow } from "@/server/domain/final-session-ranking";
import type { FinalSessionSnapshotPayload } from "@/server/services/final-session-service";

export type PublicTeamCardStatus =
  | "READY"
  | "LIVE"
  | "JUDGING"
  | "QUALIFIED"
  | "ELIMINATED"
  | "CHAMPION";

export type PublicAchievement = "FINALIST" | "TOP_4" | "RUNNER_UP" | "CHAMPION";

const LIVE_PHASE = new Set(["SPRINT", "PITCH"]);
const JUDGING_PHASE = new Set(["SCORING", "VERDICT", "TIE_REVIEW", "NEEDS_VERDICT"]);

export function isSessionResultPublished(resultStatus: string): boolean {
  return resultStatus === "PUBLISHED";
}

export function parsePublishedSnapshot(
  payload: unknown,
): FinalSessionSnapshotPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as FinalSessionSnapshotPayload;
  if (!Array.isArray(value.rankings)) return null;
  return value;
}

export function resolvePublicTeamCardStatus(params: {
  isCurrentSession: boolean;
  matchStatus: string;
  resultPublished: boolean;
  snapshotRow: FinalSessionRankingRow | null;
  qualificationCount: number;
}): PublicTeamCardStatus {
  if (params.resultPublished && params.snapshotRow) {
    if (params.qualificationCount === 1 && params.snapshotRow.qualified && params.snapshotRow.rank === 1) {
      return "CHAMPION";
    }
    if (params.snapshotRow.qualified) return "QUALIFIED";
    return "ELIMINATED";
  }
  if (params.isCurrentSession) {
    if (LIVE_PHASE.has(params.matchStatus)) return "LIVE";
    if (JUDGING_PHASE.has(params.matchStatus)) return "JUDGING";
  }
  return "READY";
}

export function computeAchievements(params: {
  finalistId: string;
  sessions: Array<{
    roundOrder: number;
    qualificationCount: number;
    resultPublished: boolean;
    snapshot: FinalSessionSnapshotPayload | null;
  }>;
}): PublicAchievement[] {
  const achievements = new Set<PublicAchievement>();
  const inRound1 = params.sessions.some(
    (session) =>
      session.roundOrder === 1 &&
      session.snapshot?.rankings.some((row) => row.finalistId === params.finalistId),
  );
  if (inRound1) achievements.add("FINALIST");

  for (const session of params.sessions) {
    if (!session.resultPublished || !session.snapshot) continue;
    const row = session.snapshot.rankings.find((item) => item.finalistId === params.finalistId);
    if (!row) continue;
    if (session.roundOrder === 1 && row.qualified) achievements.add("TOP_4");
    if (session.roundOrder === 3 && session.qualificationCount === 1) {
      if (row.qualified && row.rank === 1) achievements.add("CHAMPION");
      if (!row.qualified && row.rank === 2) achievements.add("RUNNER_UP");
    }
  }
  return [...achievements];
}

export function publicScoresFromSnapshotRow(
  row: FinalSessionRankingRow | null,
  publicScoresEnabled: boolean,
  resultPublished: boolean,
): { aggregateScore: string | null; tieBreakScore: string | null } {
  if (!publicScoresEnabled || !resultPublished || !row) {
    return { aggregateScore: null, tieBreakScore: null };
  }
  return {
    aggregateScore: row.aggregateScore,
    tieBreakScore: row.tieBreakScore,
  };
}

export function arenaGridColumns(activeCount: number): number {
  if (activeCount <= 2) return 2;
  if (activeCount <= 4) return 2;
  return 4;
}
