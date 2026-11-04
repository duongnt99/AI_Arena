import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings, type CompetitionSettings } from "@/config/competition-settings";
import { getProductionCompetition } from "@/server/services/competition-service";
import { getReconciledTimersForMatch } from "@/server/services/match-service";
import { remainingTimerSeconds } from "@/server/domain/timer";
import {
  aggregateJudgeCriterionScores,
  buildArenaRoundHistory,
  extractMemberNamesFromRegistration,
  type ArenaVisibility,
} from "@/server/domain/finals-arena-enrichment";
import {
  computeAchievements,
  isSessionResultPublished,
  parsePublishedSnapshot,
  publicScoresFromSnapshotRow,
  resolvePublicTeamCardStatus,
} from "@/server/domain/public-finals-arena";
import { getFinalsRubricForCompetition } from "@/server/services/finals-rubric-service";
import type {
  PublicArenaParticipant,
  PublicArenaSession,
  PublicFinalsArenaPayload,
} from "@/types/public-finals-arena";
import { shouldExposePublicMatchWinner } from "@/server/domain/final-session-visibility";
import { formatScoreDisplay } from "@/server/domain/scoring";
import { internalSessionSnapshotAvailable } from "@/server/domain/finals-arena-enrichment";

const EMPTY_PAYLOAD: PublicFinalsArenaPayload = {
  enabled: false,
  updatedAt: new Date().toISOString(),
  mode: "HEAD_TO_HEAD",
  visibility: "public",
  publicScoresEnabled: false,
  livestream: null,
  currentMatchId: null,
  currentSessionId: null,
  sessions: [],
  legacyRounds: [],
};

type CompetitionArenaSource = {
  id: string;
  settings: CompetitionSettings;
};

async function buildFinalsArenaPayloadForCompetition(
  competition: CompetitionArenaSource,
  options: { requirePublicScoreboard: boolean; visibility: ArenaVisibility },
): Promise<PublicFinalsArenaPayload> {
  if (options.requirePublicScoreboard && !competition.settings.publicScoreboardEnabled) {
    return { ...EMPTY_PAYLOAD, updatedAt: new Date().toISOString() };
  }

  const settings = competition.settings;
  const now = new Date();

  const groupSessions = await prisma.match.findMany({
    where: { competitionId: competition.id, format: "GROUP_RANKING", publicStatus: { not: "ARCHIVED" } },
    include: {
      round: true,
      participants: {
        orderBy: { displayOrder: "asc" },
        include: { finalist: true },
      },
      presentationParticipant: { include: { finalist: true } },
      resultSnapshots: { orderBy: { version: "desc" }, take: 1 },
      timers: true,
    },
    orderBy: { code: "asc" },
  });

  const legacyRounds = await prisma.finalRound.findMany({
    where: {
      competitionId: competition.id,
      matches: { some: { format: "HEAD_TO_HEAD", publicStatus: { not: "ARCHIVED" } } },
    },
    include: {
      matches: {
        where: { format: "HEAD_TO_HEAD", publicStatus: { not: "ARCHIVED" } },
        include: { competitorA: true, competitorB: true, winner: true },
        orderBy: { code: "asc" },
      },
    },
    orderBy: { order: "asc" },
  });

  const sessionMeta = groupSessions.map((session) => {
    const resultPublished = isSessionResultPublished(session.resultStatus);
    const snapshot = resultPublished
      ? parsePublishedSnapshot(session.resultSnapshots[0]?.payload)
      : null;
    return {
      id: session.id,
      roundOrder: session.round.order,
      qualificationCount: session.qualificationCount ?? 0,
      resultPublished,
      snapshot,
    };
  });

  const historySessions = groupSessions.map((session) => ({
    id: session.id,
    code: session.code,
    roundOrder: session.round.order,
    qualificationCount: session.qualificationCount ?? 0,
    matchStatus: session.status,
    resultStatus: session.resultStatus,
    isCurrent: settings.currentMatchId === session.id,
    participantFinalistIds: session.participants.map((p) => p.finalistId),
    snapshotPayload: session.resultSnapshots[0]?.payload,
    tieBreakCriterionCode:
      parsePublishedSnapshot(session.resultSnapshots[0]?.payload)?.tieBreakCriterionCode ??
      settings.finalTieBreakCriterionCode,
  }));

  const finalistIds = [
    ...new Set(
      groupSessions.flatMap((session) => session.participants.map((participant) => participant.finalistId)),
    ),
  ];

  const finalistsWithRegistration = finalistIds.length
    ? await prisma.finalist.findMany({
        where: { id: { in: finalistIds }, competitionId: competition.id },
        select: {
          id: true,
          registration: {
            select: {
              type: true,
              owner: {
                select: {
                  name: true,
                  profile: {
                    select: { fullName: true, consentToPublicFinalistProfile: true },
                  },
                },
              },
              team: {
                select: {
                  members: {
                    select: {
                      status: true,
                      user: { select: { name: true, profile: { select: { fullName: true } } } },
                    },
                    orderBy: { createdAt: "asc" },
                  },
                },
              },
            },
          },
        },
      })
    : [];

  const memberNamesByFinalist = new Map(
    finalistsWithRegistration.map((finalist) => [
      finalist.id,
      extractMemberNamesFromRegistration(finalist.registration, options.visibility),
    ]),
  );

  const matchIds = groupSessions.map((session) => session.id);
  const rubric = await getFinalsRubricForCompetition(competition.id);
  const criteriaById = new Map(
    (rubric?.criteria ?? []).map((criterion) => [
      criterion.id,
      { code: criterion.code, name: criterion.titleVi },
    ]),
  );
  const judgeScoreRows =
    matchIds.length > 0 && criteriaById.size > 0
      ? await prisma.judgeScore.findMany({
          where: { matchId: { in: matchIds }, status: "SUBMITTED" },
          select: {
            matchId: true,
            competitorId: true,
            items: { select: { criterionId: true, normalizedScore: true } },
          },
        })
      : [];
  const criterionAveragesByMatchFinalist = aggregateJudgeCriterionScores(
    judgeScoreRows,
    criteriaById,
  );

  const roundHistoryByFinalist = new Map(
    finalistIds.map((finalistId) => [
      finalistId,
      buildArenaRoundHistory({
        finalistId,
        visibility: options.visibility,
        publicScoresEnabled: settings.publicScoresEnabled,
        sessions: historySessions,
        criterionAveragesByMatchFinalist,
      }),
    ]),
  );

  const sessions: PublicArenaSession[] = [];
  for (const session of groupSessions) {
    const resultPublished = isSessionResultPublished(session.resultStatus);
    const snapshotAvailable =
      resultPublished ||
      (options.visibility === "internal" && internalSessionSnapshotAvailable(session.resultStatus));
    const snapshot = snapshotAvailable
      ? parsePublishedSnapshot(session.resultSnapshots[0]?.payload)
      : null;
    const isCurrent = settings.currentMatchId === session.id;
    session.timers = await getReconciledTimersForMatch(session.id, now);

    const participants: PublicArenaParticipant[] = session.participants.map((participant) => {
      const snapshotRow =
        snapshot?.rankings.find((row) => row.finalistId === participant.finalistId) ?? null;
      const achievements = computeAchievements({
        finalistId: participant.finalistId,
        sessions: sessionMeta,
      });
      const scores =
        options.visibility === "internal" && snapshotRow
          ? {
              aggregateScore: formatScoreDisplay(snapshotRow.aggregateScore),
              tieBreakScore: formatScoreDisplay(snapshotRow.tieBreakScore),
            }
          : publicScoresFromSnapshotRow(
              snapshotRow,
              settings.publicScoresEnabled,
              resultPublished,
            );
      const tieBreakLabel =
        snapshot?.tieBreakCriterionCode ?? settings.finalTieBreakCriterionCode ?? "FEASIBILITY";
      const criterionKey = `${session.id}:${participant.finalistId}`;
      const showSessionCriteria =
        options.visibility === "internal"
          ? Boolean(snapshotRow)
          : resultPublished && settings.publicScoresEnabled && Boolean(snapshotRow);

      return {
        finalistId: participant.finalistId,
        matchParticipantId: participant.id,
        teamNumber: participant.displayOrder + 1,
        name: participant.finalist.displayName,
        university: participant.finalist.institutionPublic,
        cardStatus: resolvePublicTeamCardStatus({
          isCurrentSession: isCurrent,
          matchStatus: session.status,
          resultPublished:
            options.visibility === "internal" ? Boolean(snapshotRow) : resultPublished,
          snapshotRow,
          qualificationCount: session.qualificationCount ?? 0,
        }),
        achievements,
        aggregateScore: scores.aggregateScore,
        tieBreakScore: scores.tieBreakScore,
        sessionMatchId: session.id,
        isActiveInSession: true,
        memberNames: memberNamesByFinalist.get(participant.finalistId) ?? [],
        roundHistory: roundHistoryByFinalist.get(participant.finalistId) ?? [],
        criterionBreakdown: showSessionCriteria
          ? (criterionAveragesByMatchFinalist.get(criterionKey) ?? [])
          : [],
        tieBreakCriterionLabel: tieBreakLabel,
      };
    });

    let activeParticipants: PublicArenaParticipant[];
    let honouredParticipants: PublicArenaParticipant[];
    if (!resultPublished) {
      activeParticipants = participants.map((p) => ({ ...p, isActiveInSession: true }));
      honouredParticipants = [];
    } else {
      activeParticipants = participants
        .filter((p) => {
          const row = session.participants.find((item) => item.finalistId === p.finalistId);
          return row?.status === "ACTIVE" || row?.status === "QUALIFIED";
        })
        .map((p) => ({ ...p, isActiveInSession: true }));
      honouredParticipants = participants
        .filter((p) => {
          const row = session.participants.find((item) => item.finalistId === p.finalistId);
          return row?.status === "ELIMINATED";
        })
        .map((p) => ({ ...p, isActiveInSession: false }));
    }

    sessions.push({
      id: session.id,
      code: session.code,
      roundOrder: session.round.order,
      roundLabel: session.round.displayName,
      qualificationCount: session.qualificationCount ?? 0,
      matchStatus: session.status,
      resultPublished,
      presentationTeamName: session.presentationParticipant?.finalist.displayName ?? null,
      timers: session.timers.map((timer) => ({
        kind: timer.kind,
        status: timer.status,
        remainingSeconds:
          timer.status === "RUNNING"
            ? remainingTimerSeconds({
                now,
                status: timer.status,
                durationSeconds: timer.durationSeconds,
                remainingSnapshot: timer.remainingSnapshot,
                startedAt: timer.startedAt,
                pausedAt: timer.pausedAt,
                accumulatedPausedMs: timer.accumulatedPausedMs,
              })
            : timer.status === "PAUSED" || timer.status === "COMPLETED"
              ? timer.remainingSnapshot
              : null,
      })),
      activeParticipants,
      honouredParticipants,
    });
  }

  const livestream =
    settings.livestreamEnabled && settings.livestreamUrl.trim()
      ? {
          enabled: true,
          url: settings.livestreamUrl.trim(),
          status: settings.livestreamStatus,
        }
      : null;

  return {
    enabled: true,
    updatedAt: now.toISOString(),
    mode: groupSessions.length > 0 ? "GROUP_RANKING" : "HEAD_TO_HEAD",
    visibility: options.visibility,
    publicScoresEnabled: settings.publicScoresEnabled,
    livestream,
    currentMatchId: settings.currentMatchId,
    currentSessionId: groupSessions.some((s) => s.id === settings.currentMatchId)
      ? settings.currentMatchId
      : null,
    sessions,
    legacyRounds: legacyRounds.map((round) => ({
      id: round.id,
      name: round.displayName,
      matches: round.matches.map((match) => ({
        id: match.id,
        code: match.code,
        status: match.status,
        competitorA: match.competitorA?.displayName ?? null,
        competitorB: match.competitorB?.displayName ?? null,
        winner: shouldExposePublicMatchWinner({
          format: match.format,
          resultStatus: match.resultStatus,
        })
          ? match.winner?.displayName ?? null
          : null,
      })),
    })),
  };
}

export async function getPublicFinalsArenaPayload(): Promise<PublicFinalsArenaPayload> {
  const competition = await getProductionCompetition();
  if (!competition) {
    return { ...EMPTY_PAYLOAD, updatedAt: new Date().toISOString() };
  }
  return buildFinalsArenaPayloadForCompetition(competition, {
    requirePublicScoreboard: true,
    visibility: "public",
  });
}

/** Admin-only rehearsal arena payload (never mounted on public routes). */
export async function getRehearsalFinalsArenaPayload(competitionId: string): Promise<PublicFinalsArenaPayload> {
  const row = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!row?.isRehearsal) {
    throw new Error("Rehearsal competition required");
  }
  const competition = {
    id: row.id,
    settings: parseCompetitionSettings(row.settings),
  };
  return buildFinalsArenaPayloadForCompetition(competition, {
    requirePublicScoreboard: false,
    visibility: "internal",
  });
}

/** Ensures response JSON never includes internal live-screen fields. */
export function assertPublicArenaPayloadSafe(payload: PublicFinalsArenaPayload): void {
  const serialized = JSON.stringify(payload);
  if (serialized.includes("screenShare") || serialized.includes("registrationId")) {
    throw new Error("Public arena payload leaked internal fields.");
  }
  if (serialized.includes("WebRTC")) {
    throw new Error("Public arena payload leaked restricted fields.");
  }
  if (serialized.match(/"email"|studentId|registrationId|judgeId/i)) {
    throw new Error("Public arena payload leaked restricted fields.");
  }
}
