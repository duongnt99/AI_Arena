import type { FinalSessionRankingRow } from "@/server/domain/final-session-ranking";
import type { FinalSessionSnapshotPayload } from "@/server/services/final-session-service";
import {
  isSessionResultPublished,
  parsePublishedSnapshot,
  resolvePublicTeamCardStatus,
} from "@/server/domain/public-finals-arena";
import { formatScoreDisplay } from "@/server/domain/scoring";

export type ArenaVisibility = "public" | "internal";

export type ArenaCriterionAverage = {
  code: string;
  label: string;
  average: string;
};

export type ArenaRoundHistoryEntry = {
  sessionCode: string;
  roundOrder: number;
  aggregateScore: string | null;
  rank: number | null;
  outcomeLabel: string | null;
  tieBreakScore: string | null;
  criteria: ArenaCriterionAverage[];
};

const OUTCOME_LABEL: Record<string, string> = {
  CHAMPION: "Vô địch",
  QUALIFIED: "Đi tiếp",
  ELIMINATED: "Dừng cuộc chơi",
};

export function internalSessionSnapshotAvailable(resultStatus: string): boolean {
  return ["FINALIZED", "PUBLISHED", "NEEDS_VERDICT"].includes(resultStatus);
}

export function sessionSnapshotVisible(
  visibility: ArenaVisibility,
  resultStatus: string,
): boolean {
  if (visibility === "internal") {
    return internalSessionSnapshotAvailable(resultStatus);
  }
  return isSessionResultPublished(resultStatus);
}

export function buildArenaRoundHistory(params: {
  finalistId: string;
  visibility: ArenaVisibility;
  publicScoresEnabled: boolean;
  sessions: Array<{
    id: string;
    code: string;
    roundOrder: number;
    qualificationCount: number;
    matchStatus: string;
    resultStatus: string;
    isCurrent: boolean;
    participantFinalistIds: string[];
    snapshotPayload: unknown;
    tieBreakCriterionCode: string;
  }>;
  criterionAveragesByMatchFinalist: Map<string, ArenaCriterionAverage[]>;
}): ArenaRoundHistoryEntry[] {
  const { finalistId, visibility, publicScoresEnabled, sessions, criterionAveragesByMatchFinalist } =
    params;

  return sessions.map((session) => {
    const participated = session.participantFinalistIds.includes(finalistId);
    if (!participated) {
      return {
        sessionCode: session.code,
        roundOrder: session.roundOrder,
        aggregateScore: null,
        rank: null,
        outcomeLabel: null,
        tieBreakScore: null,
        criteria: [],
      };
    }

    const snapshotVisible = sessionSnapshotVisible(visibility, session.resultStatus);
    const snapshot = snapshotVisible ? parsePublishedSnapshot(session.snapshotPayload) : null;
    const row = snapshot?.rankings.find((item) => item.finalistId === finalistId) ?? null;

    const resultPublished = isSessionResultPublished(session.resultStatus);
    const showOutcome = visibility === "internal" ? Boolean(row) : resultPublished && Boolean(row);
    const showNumericScores =
      visibility === "internal"
        ? Boolean(row)
        : resultPublished && publicScoresEnabled && Boolean(row);

    let outcomeLabel: string | null = null;
    if (showOutcome && row) {
      const cardStatus = resolvePublicTeamCardStatus({
        isCurrentSession: session.isCurrent,
        matchStatus: session.matchStatus,
        resultPublished: visibility === "internal" ? Boolean(row) : resultPublished,
        snapshotRow: row,
        qualificationCount: session.qualificationCount,
      });
      outcomeLabel = OUTCOME_LABEL[cardStatus] ?? null;
      if (cardStatus === "READY" || cardStatus === "LIVE" || cardStatus === "JUDGING") {
        outcomeLabel = null;
      }
    }

    const criteriaKey = `${session.id}:${finalistId}`;
    const criteria =
      showNumericScores ? (criterionAveragesByMatchFinalist.get(criteriaKey) ?? []) : [];

    return {
      sessionCode: session.code,
      roundOrder: session.roundOrder,
      aggregateScore: showNumericScores && row ? formatScoreDisplay(row.aggregateScore) : null,
      rank: showOutcome && row ? row.rank : null,
      outcomeLabel: showOutcome ? outcomeLabel : null,
      tieBreakScore:
        showNumericScores && row?.tieBreakScore
          ? formatScoreDisplay(row.tieBreakScore)
          : null,
      criteria,
    };
  });
}

export function extractMemberNamesFromRegistration(
  registration: {
    type: string;
    owner: {
      name: string | null;
      profile: { fullName: string | null; consentToPublicFinalistProfile: boolean } | null;
    };
    team: {
      members: Array<{
        status: string;
        user: { name: string | null; profile: { fullName: string | null } | null };
      }>;
    } | null;
  },
  visibility: ArenaVisibility,
): string[] {
  const allowPublicMembers =
    visibility === "internal" || Boolean(registration.owner.profile?.consentToPublicFinalistProfile);
  if (!allowPublicMembers) return [];

  if (registration.type === "TEAM" && registration.team) {
    return registration.team.members
      .filter((member) => member.status === "ACCEPTED")
      .map((member) => member.user.profile?.fullName || member.user.name || "Thành viên")
      .filter(Boolean);
  }
  const solo = registration.owner.profile?.fullName || registration.owner.name;
  return solo ? [solo] : [];
}

export function aggregateJudgeCriterionScores(
  rows: Array<{
    matchId: string;
    competitorId: string;
    items: Array<{ criterionId: string; normalizedScore: { toString(): string } }>;
  }>,
  criteriaById: Map<string, { code: string; name: string }>,
): Map<string, ArenaCriterionAverage[]> {
  const bucket = new Map<string, Map<string, string[]>>();

  for (const row of rows) {
    const key = `${row.matchId}:${row.competitorId}`;
    let criterionMap = bucket.get(key);
    if (!criterionMap) {
      criterionMap = new Map();
      bucket.set(key, criterionMap);
    }
    for (const item of row.items) {
      const list = criterionMap.get(item.criterionId) ?? [];
      list.push(item.normalizedScore.toString());
      criterionMap.set(item.criterionId, list);
    }
  }

  const result = new Map<string, ArenaCriterionAverage[]>();
  for (const [key, criterionMap] of bucket) {
    const averages: ArenaCriterionAverage[] = [];
    for (const [criterionId, values] of criterionMap) {
      const meta = criteriaById.get(criterionId);
      if (!meta || values.length === 0) continue;
      const sum = values.reduce((acc, value) => acc + Number(value), 0);
      averages.push({
        code: meta.code,
        label: meta.name,
        average: formatScoreDisplay(String(sum / values.length)),
      });
    }
    averages.sort((a, b) => a.code.localeCompare(b.code, "vi"));
    result.set(key, averages);
  }
  return result;
}

export type { FinalSessionRankingRow };
