import {
  MatchFormat,
  MatchParticipantStatus,
  MatchResultDecisionType,
  MatchSessionResultStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { parseCompetitionSettings } from "@/config/competition-settings";
import {
  findTieBreakCriterionId,
  resolveFinalTieBreakCriterionCode,
} from "@/server/domain/final-tie-break";
import {
  assertAssignedJudgesScoredCompletely,
  assertManualQualifiedFinalistIds,
  championFinalistId,
  rankFinalSessionParticipants,
  sessionHasPendingJudgeScores,
  sessionJudgingIsComplete,
  type AggregateCutoffTieState,
  type FinalSessionJudgeScoreInput,
  type FinalSessionRankingRow,
} from "@/server/domain/final-session-ranking";
import {
  getFinalsRubricForCompetition,
  lockFinalsRubricForCompetition,
} from "@/server/services/finals-rubric-service";
import { loadCanonicalFinalRubricSource } from "@/server/domain/finals-rubric-resolution";
import { assertNextSessionAllowsReopen } from "@/server/domain/finals-session-reopen";
import { assertPersistedJudgesMeetMinimum } from "@/server/domain/group-ranking-judge-guards";
import {
  nextSessionParticipantConflictMessage,
  planNextSessionParticipantSync,
} from "@/server/domain/final-session-advancement";

export const GROUP_RANKING_ROUND_SPECS = [
  { order: 1, code: "CK-V1", displayName: "Vòng 1 — 8 đội", qualificationCount: 4 },
  { order: 2, code: "CK-V2", displayName: "Vòng 2 — 4 đội", qualificationCount: 2 },
  { order: 3, code: "CK-V3", displayName: "Vòng 3 — Chung kết", qualificationCount: 1 },
] as const;

export type FinalSessionSnapshotPayload = {
  rubricId: string;
  rubricVersionNumber: number;
  tieBreakCriterionCode: string;
  qualificationCount: number;
  rankings: FinalSessionRankingRow[];
  needsVerdict: boolean;
  cutoffTie?: AggregateCutoffTieState;
};

const matchSessionInclude = {
  participants: { orderBy: { displayOrder: "asc" } },
  judgeAssignments: { include: { scores: { include: { items: true } } } },
  sessionVerdict: true,
  resultSnapshots: { orderBy: { version: "desc" }, take: 1 },
  nextSession: { include: { participants: true } },
  round: true,
} satisfies Prisma.MatchInclude;

type MatchWithSession = Prisma.MatchGetPayload<{ include: typeof matchSessionInclude }>;

function activeFinalistIds(match: MatchWithSession): string[] {
  return match.participants
    .filter((participant) => participant.status === "ACTIVE")
    .map((participant) => participant.finalistId);
}

function buildJudgeScoreInputs(
  match: MatchWithSession,
  tieBreakCriterionId: string,
): FinalSessionJudgeScoreInput[] {
  const rows: FinalSessionJudgeScoreInput[] = [];
  for (const assignment of match.judgeAssignments) {
    for (const score of assignment.scores) {
      const tieBreakItem = score.items.find((item) => item.criterionId === tieBreakCriterionId);
      rows.push({
        judgeId: assignment.judgeId,
        finalistId: score.competitorId,
        totalNormalized: score.totalNormalized.toString(),
        tieBreakNormalized: tieBreakItem?.normalizedScore.toString() ?? "0",
        status: score.status,
      });
    }
  }
  return rows;
}

export function evaluateSessionResultStatus(
  match: Pick<MatchWithSession, "format" | "resultStatus" | "participants" | "judgeAssignments" | "qualificationCount">,
  requiredJudgeCount: number,
  judgeScores: FinalSessionJudgeScoreInput[],
): MatchSessionResultStatus {
  if (match.format !== "GROUP_RANKING") {
    return match.resultStatus;
  }
  if (match.resultStatus === "FINALIZED" || match.resultStatus === "PUBLISHED") {
    return match.resultStatus;
  }
  if (match.resultStatus === "NEEDS_VERDICT") {
    return "NEEDS_VERDICT";
  }
  const complete = sessionJudgingIsComplete({
    activeFinalistIds: activeFinalistIds(match as MatchWithSession),
    judgeAssignmentStatuses: match.judgeAssignments.map((assignment) => assignment.status),
    judgeScores,
    requiredJudgeCount,
    assignedJudgeCount: match.judgeAssignments.length,
  });
  return complete ? "READY" : "OPEN";
}

export async function initializeGroupRankingFinals(params: {
  actorUserId: string;
  competitionId: string;
  reason: string;
}) {
  const reason = params.reason.trim();
  if (reason.length < 3) {
    throw new Error("Cần ghi lý do khi khởi tạo vòng chung kết.");
  }
  const existingGroup = await prisma.match.count({
    where: { competitionId: params.competitionId, format: "GROUP_RANKING" },
  });
  if (existingGroup > 0) {
    throw new Error("Cuộc thi đã có session vòng chung kết theo thể thức xếp hạng.");
  }
  const finalists = await prisma.finalist.findMany({
    where: { competitionId: params.competitionId, registration: { status: "SELECTED" } },
    orderBy: [{ seed: "asc" }, { createdAt: "asc" }],
  });
  if (finalists.length !== 8) {
    throw new Error(`Cần đúng 8 đội vào chung kết; hiện có ${finalists.length}.`);
  }

  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: params.competitionId },
  });
  const initSettings = parseCompetitionSettings(competition.settings);
  const activeRubric = await loadCanonicalFinalRubricSource(
    params.competitionId,
    initSettings.finalsLockedRubricId,
    prisma,
  );

  const created = await prisma.$transaction(async (tx) => {
    const rounds = [];
    for (const spec of GROUP_RANKING_ROUND_SPECS) {
      rounds.push(
        await tx.finalRound.upsert({
          where: { competitionId_order: { competitionId: params.competitionId, order: spec.order } },
          create: {
            competitionId: params.competitionId,
            name: `final-round-${spec.order}`,
            displayName: spec.displayName,
            order: spec.order,
            status: spec.order === 1 ? "SCHEDULED" : "DRAFT",
          },
          update: { displayName: spec.displayName },
        }),
      );
    }
    const sessionMatches: Array<{ id: string }> = [];
    for (const [index, spec] of GROUP_RANKING_ROUND_SPECS.entries()) {
      sessionMatches.push(
        await tx.match.create({
          data: {
            competitionId: params.competitionId,
            roundId: rounds[index]!.id,
            code: spec.code,
            format: "GROUP_RANKING",
            qualificationCount: spec.qualificationCount,
            status: "DRAFT",
            publicStatus: "DRAFT",
            resultStatus: "OPEN",
          },
        }),
      );
    }
    for (let index = 0; index < sessionMatches.length - 1; index += 1) {
      await tx.match.update({
        where: { id: sessionMatches[index]!.id },
        data: { nextSessionMatchId: sessionMatches[index + 1]!.id },
      });
    }
    await tx.matchParticipant.createMany({
      data: finalists.map((finalist, displayOrder) => ({
        matchId: sessionMatches[0]!.id,
        finalistId: finalist.id,
        displayOrder,
        status: "ACTIVE",
      })),
    });
    return sessionMatches.map((match) => match.id);
  });

  await lockFinalsRubricForCompetition({
    competitionId: params.competitionId,
    rubricId: activeRubric.id,
    rubricVersionNumber: activeRubric.versionNumber,
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "finals.initialize_group_ranking",
    entityType: "Competition",
    entityId: params.competitionId,
    reason,
    after: {
      matchIds: created,
      lockedRubricId: activeRubric.id,
      lockedRubricVersionNumber: activeRubric.versionNumber,
    },
  });

  return {
    matchIds: created,
    lockedRubricId: activeRubric.id,
    lockedRubricVersionNumber: activeRubric.versionNumber,
  };
}

async function resolveSessionRubric(match: MatchWithSession) {
  const rubric = await getFinalsRubricForCompetition(match.competitionId);
  if (!rubric) {
    throw new Error("Chưa có rubric chung kết đang khóa.");
  }
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: match.competitionId },
  });
  const settings = parseCompetitionSettings(competition.settings);
  const tieBreakCode = resolveFinalTieBreakCriterionCode(
    rubric.criteria,
    settings.finalTieBreakCriterionCode,
  );
  const tieBreakCriterionId = findTieBreakCriterionId(rubric.criteria, tieBreakCode);
  return { rubric, tieBreakCode, tieBreakCriterionId, settings };
}

async function persistSnapshot(params: {
  tx: Prisma.TransactionClient;
  match: MatchWithSession;
  actorUserId: string;
  rubricId: string;
  rubricVersionNumber: number;
  payload: FinalSessionSnapshotPayload;
  decisionType: MatchResultDecisionType;
}) {
  const latestVersion = params.match.resultSnapshots[0]?.version ?? 0;
  await params.tx.matchResultSnapshot.create({
    data: {
      matchId: params.match.id,
      version: latestVersion + 1,
      rubricId: params.rubricId,
      rubricVersionNumber: params.rubricVersionNumber,
      payload: params.payload,
      decisionType: params.decisionType,
      finalizedAt: new Date(),
      finalizedById: params.actorUserId,
    },
  });
}

async function applyQualificationToNextSession(params: {
  tx: Prisma.TransactionClient;
  match: MatchWithSession;
  qualifiedFinalistIds: string[];
  rankings: FinalSessionRankingRow[];
}): Promise<"skip" | "create" | "noop" | "replace"> {
  const now = new Date();
  for (const row of params.rankings) {
    await params.tx.matchParticipant.update({
      where: { id: row.participantId },
      data: {
        rank: row.rank,
        aggregateScore: row.aggregateScore,
        tieBreakScore: row.tieBreakScore,
        status: row.qualified ? "QUALIFIED" : "ELIMINATED",
        qualifiedAt: row.qualified ? now : null,
      },
    });
  }
  if (!params.match.nextSessionMatchId || params.qualifiedFinalistIds.length === 0) {
    return "skip";
  }
  const nextMatch = await params.tx.match.findUniqueOrThrow({
    where: { id: params.match.nextSessionMatchId },
    include: { participants: true },
  });
  const judgeScoreCount = await params.tx.judgeScore.count({ where: { matchId: nextMatch.id } });
  const plan = planNextSessionParticipantSync({
    existingFinalistIds: nextMatch.participants.map((p) => p.finalistId),
    qualifiedFinalistIds: params.qualifiedFinalistIds,
    nextHasJudgeScores: judgeScoreCount > 0,
    nextResultStatus: nextMatch.resultStatus,
  });
  if (plan === "skip" || plan === "noop") return plan;
  if (plan === "conflict") {
    throw new Error(nextSessionParticipantConflictMessage(nextMatch.code));
  }
  if (plan === "replace") {
    await params.tx.matchParticipant.deleteMany({ where: { matchId: nextMatch.id } });
  }
  await params.tx.matchParticipant.createMany({
    data: params.qualifiedFinalistIds.map((finalistId, displayOrder) => ({
      matchId: nextMatch.id,
      finalistId,
      displayOrder,
      status: "ACTIVE",
    })),
  });
  return plan === "replace" ? "replace" : "create";
}

/** After PUBLISH, re-apply qualifier lineup so CK-V3 is ready even if finalize was run before next session existed. */
export async function syncQualifiersToNextSessionAfterPublish(params: {
  actorUserId: string;
  matchId: string;
  reason: string;
}) {
  await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUniqueOrThrow({
      where: { id: params.matchId },
      include: {
        ...matchSessionInclude,
        resultSnapshots: { orderBy: { version: "desc" }, take: 1 },
      },
    });
    if (match.resultStatus !== "PUBLISHED") return;
    const snapshot = match.resultSnapshots[0];
    if (!snapshot) return;
    const payload = snapshot.payload as FinalSessionSnapshotPayload;
    const qualifiedFinalistIds = payload.rankings.filter((row) => row.qualified).map((row) => row.finalistId);
    const plan = await applyQualificationToNextSession({
      tx,
      match,
      qualifiedFinalistIds,
      rankings: payload.rankings,
    });
    if (plan === "skip" || plan === "noop") return;
    const nextId = match.nextSessionMatchId;
    if (!nextId) return;
    const next = await tx.match.findUnique({ where: { id: nextId }, select: { id: true, code: true } });
    if (next?.code === "CK-V3") {
      await writeAuditLog({
        actorUserId: params.actorUserId,
        competitionId: match.competitionId,
        action: "finals.ck_v3_lineup_synced",
        entityType: "Match",
        entityId: next.id,
        reason: params.reason,
        after: { fromMatchId: match.id, plan, finalistIds: qualifiedFinalistIds },
      });
    }
  });
}

export async function recordManualSessionVerdict(params: {
  actorUserId: string;
  matchId: string;
  qualifiedFinalistIds: string[];
  reason: string;
  expectedVersion: number;
}) {
  const reason = params.reason.trim();
  if (reason.length < 3) {
    throw new Error("Cần ghi lý do quyết định hòa.");
  }
  if (params.qualifiedFinalistIds.length === 0) {
    throw new Error("Cần chọn ít nhất một đội đi tiếp.");
  }

  await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUniqueOrThrow({
      where: { id: params.matchId },
      include: {
        participants: true,
        sessionVerdict: true,
        judgeAssignments: { include: { scores: { include: { items: true } } } },
      },
    });
    if (match.format !== "GROUP_RANKING") {
      throw new Error("Session không dùng thể thức xếp hạng.");
    }
    if (match.version !== params.expectedVersion) {
      throw new Error("Session vừa được cập nhật. Hãy tải lại và thử lại.");
    }
    if (match.resultStatus !== "NEEDS_VERDICT") {
      throw new Error("Session không ở trạng thái cần quyết định hòa.");
    }
    const matchForRubric = await tx.match.findUniqueOrThrow({
      where: { id: params.matchId },
      include: matchSessionInclude,
    });
    const { tieBreakCriterionId } = await resolveSessionRubric(matchForRubric);
    const judgeScores = buildJudgeScoreInputs(matchForRubric, tieBreakCriterionId);
    const rankingPreview = rankFinalSessionParticipants({
      participants: match.participants.map((participant) => ({
        participantId: participant.id,
        finalistId: participant.finalistId,
        displayOrder: participant.displayOrder,
        status: participant.status,
      })),
      judgeScores,
      qualificationCount: match.qualificationCount ?? 0,
    });
    assertManualQualifiedFinalistIds({
      qualificationCount: match.qualificationCount ?? 0,
      cutoffTie: rankingPreview.cutoffTie,
      qualifiedFinalistIds: params.qualifiedFinalistIds,
    });
    await tx.matchSessionVerdict.upsert({
      where: { matchId: match.id },
      create: {
        matchId: match.id,
        qualifiedFinalistIds: params.qualifiedFinalistIds,
        reason,
        decidedById: params.actorUserId,
      },
      update: {
        qualifiedFinalistIds: params.qualifiedFinalistIds,
        reason,
        decidedById: params.actorUserId,
        decidedAt: new Date(),
      },
    });
    await tx.match.update({
      where: { id: match.id },
      data: { version: { increment: 1 } },
    });
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "finals.session_manual_verdict",
    entityType: "Match",
    entityId: params.matchId,
    reason,
    after: { qualifiedFinalistIds: params.qualifiedFinalistIds },
  });
}

export async function finalizeSessionResult(params: {
  actorUserId: string;
  matchId: string;
  expectedVersion: number;
  reason: string;
}) {
  const reason = params.reason.trim();
  if (reason.length < 3) {
    throw new Error("Cần ghi lý do khi chốt kết quả session.");
  }

  const result = await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUniqueOrThrow({
      where: { id: params.matchId },
      include: matchSessionInclude,
    });
    if (match.format !== "GROUP_RANKING") {
      throw new Error("Chỉ finalize session thể thức xếp hạng.");
    }
    if (match.version !== params.expectedVersion) {
      throw new Error("Session vừa được cập nhật. Hãy tải lại và thử lại.");
    }
    if (match.resultStatus === "FINALIZED" || match.resultStatus === "PUBLISHED") {
      throw new Error("Session đã được chốt kết quả.");
    }
    if (match.resultStatus === "NEEDS_VERDICT" && !match.sessionVerdict) {
      throw new Error("Cần quyết định hòa trước khi chốt kết quả.");
    }
    const { rubric, tieBreakCode, tieBreakCriterionId, settings } = await resolveSessionRubric(match);
    assertPersistedJudgesMeetMinimum({
      persistedAssignmentCount: match.judgeAssignments.length,
      configuredMinimum: settings.numberOfJudgesPerMatch,
      action: "finalize",
    });
    const judgeScores = buildJudgeScoreInputs(match, tieBreakCriterionId);
    const requiredCriterionIds = rubric.criteria.map((criterion) => criterion.id);
    const activeIds = activeFinalistIds(match);
    assertAssignedJudgesScoredCompletely({
      activeFinalistIds: activeIds,
      requiredCriterionIds,
      judgeAssignments: match.judgeAssignments,
    });
    if (
      !sessionJudgingIsComplete({
        activeFinalistIds: activeIds,
        judgeAssignmentStatuses: match.judgeAssignments.map((assignment) => assignment.status),
        judgeScores,
        requiredJudgeCount: settings.numberOfJudgesPerMatch,
        assignedJudgeCount: match.judgeAssignments.length,
      })
    ) {
      throw new Error("Chưa đủ điểm chấm: mọi BGK được gán phải SUBMITTED cho mọi đội ACTIVE.");
    }

    const manualIds = match.sessionVerdict
      ? (match.sessionVerdict.qualifiedFinalistIds as string[])
      : undefined;

    const ranking = rankFinalSessionParticipants({
      participants: match.participants.map((participant) => ({
        participantId: participant.id,
        finalistId: participant.finalistId,
        displayOrder: participant.displayOrder,
        status: participant.status,
      })),
      judgeScores,
      qualificationCount: match.qualificationCount ?? 0,
      manualQualifiedFinalistIds: manualIds,
    });

    const payload: FinalSessionSnapshotPayload = {
      rubricId: rubric.id,
      rubricVersionNumber: rubric.versionNumber,
      tieBreakCriterionCode: tieBreakCode,
      qualificationCount: match.qualificationCount ?? 0,
      rankings: ranking.rankings,
      needsVerdict: ranking.needsVerdict,
      cutoffTie: ranking.cutoffTie,
    };

    const decisionType: MatchResultDecisionType = manualIds ? "MANUAL" : "AUTO";

    if (ranking.needsVerdict) {
      await persistSnapshot({
        tx,
        match,
        actorUserId: params.actorUserId,
        rubricId: rubric.id,
        rubricVersionNumber: rubric.versionNumber,
        payload,
        decisionType: "AUTO",
      });
      await tx.match.update({
        where: { id: match.id },
        data: {
          resultStatus: "NEEDS_VERDICT",
          finalizedAt: new Date(),
          finalizedById: params.actorUserId,
          version: { increment: 1 },
        },
      });
      return { resultStatus: "NEEDS_VERDICT" as const, snapshot: payload };
    }

    await applyQualificationToNextSession({
      tx,
      match,
      qualifiedFinalistIds: ranking.qualifiedFinalistIds,
      rankings: ranking.rankings,
    });

    await persistSnapshot({
      tx,
      match,
      actorUserId: params.actorUserId,
      rubricId: rubric.id,
      rubricVersionNumber: rubric.versionNumber,
      payload,
      decisionType,
    });

    const championId =
      (match.qualificationCount ?? 0) === 1 ? championFinalistId(ranking.rankings) : null;

    await tx.match.update({
      where: { id: match.id },
      data: {
        resultStatus: "FINALIZED",
        finalizedAt: new Date(),
        finalizedById: params.actorUserId,
        winnerId: championId ?? match.winnerId,
        status: championId ? "COMPLETED" : match.status,
        version: { increment: 1 },
      },
    });

    return { resultStatus: "FINALIZED" as const, snapshot: payload, championId };
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "finals.session_finalize",
    entityType: "Match",
    entityId: params.matchId,
    reason,
    after: result,
  });

  return result;
}

export async function publishSessionResults(params: {
  actorUserId: string;
  matchId: string;
  expectedVersion: number;
  reason: string;
}) {
  const reason = params.reason.trim();
  if (reason.length < 3) {
    throw new Error("Cần ghi lý do khi công bố kết quả.");
  }

  await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUniqueOrThrow({
      where: { id: params.matchId },
      include: {
        judgeAssignments: { include: { scores: true } },
      },
    });
    if (match.format !== "GROUP_RANKING") {
      throw new Error("Chỉ publish session thể thức xếp hạng.");
    }
    if (match.version !== params.expectedVersion) {
      throw new Error("Session vừa được cập nhật. Hãy tải lại và thử lại.");
    }
    if (match.resultStatus !== "FINALIZED") {
      throw new Error("Chỉ công bố sau khi session đã FINALIZED.");
    }
    if (sessionHasPendingJudgeScores(match.judgeAssignments)) {
      throw new Error(
        "Còn phiếu chấm chưa nộp hoặc đang mở lại — hoàn tất chấm trước khi công bố.",
      );
    }
    await tx.match.update({
      where: { id: match.id },
      data: {
        resultStatus: "PUBLISHED",
        resultPublishedAt: new Date(),
        version: { increment: 1 },
      },
    });
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "finals.session_publish",
    entityType: "Match",
    entityId: params.matchId,
    reason,
  });

  await syncQualifiersToNextSessionAfterPublish({
    actorUserId: params.actorUserId,
    matchId: params.matchId,
    reason,
  });
}

export async function reopenSessionFinalization(params: {
  actorUserId: string;
  matchId: string;
  expectedVersion: number;
  reason: string;
  confirmation: string;
}) {
  const reason = params.reason.trim();
  if (reason.length < 3) {
    throw new Error("Cần ghi lý do khi mở lại kết quả.");
  }
  if (params.confirmation.trim() !== "REOPEN FINALIZATION") {
    throw new Error('Xác nhận không đúng. Gõ chính xác "REOPEN FINALIZATION".');
  }

  await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUniqueOrThrow({
      where: { id: params.matchId },
      include: {
        participants: true,
        resultSnapshots: { orderBy: { version: "desc" }, take: 1 },
        nextSession: { include: { participants: true } },
      },
    });
    if (match.format !== "GROUP_RANKING") {
      throw new Error("Chỉ reopen session thể thức xếp hạng.");
    }
    if (match.version !== params.expectedVersion) {
      throw new Error("Session vừa được cập nhật. Hãy tải lại và thử lại.");
    }
    if (match.resultStatus === "PUBLISHED") {
      throw new Error("Không thể mở lại sau khi đã PUBLISHED.");
    }
    if (match.resultStatus !== "FINALIZED" && match.resultStatus !== "NEEDS_VERDICT") {
      throw new Error("Chỉ mở lại khi session đã FINALIZED hoặc NEEDS_VERDICT.");
    }

    if (match.nextSessionMatchId) {
      const nextFull = await tx.match.findUnique({
        where: { id: match.nextSessionMatchId },
        include: {
          participants: { select: { id: true } },
          judgeAssignments: { select: { status: true } },
        },
      });
      const judgeScoreCount = nextFull
        ? await tx.judgeScore.count({ where: { matchId: nextFull.id } })
        : 0;
      assertNextSessionAllowsReopen({
        nextSession: nextFull
          ? {
              status: nextFull.status,
              resultStatus: nextFull.resultStatus,
              participantCount: nextFull.participants.length,
            }
          : null,
        hasJudgeScores: judgeScoreCount > 0,
        hasSubmittedJudgeAssignment: (nextFull?.judgeAssignments ?? []).some(
          (assignment) => assignment.status === "SUBMITTED",
        ),
      });
    }

    const latestSnapshot = match.resultSnapshots[0];
    const qualifiedFinalistIds =
      latestSnapshot
        ? ((latestSnapshot.payload as FinalSessionSnapshotPayload).rankings ?? [])
            .filter((row) => row.qualified)
            .map((row) => row.finalistId)
        : [];

    if (match.nextSessionMatchId && qualifiedFinalistIds.length > 0 && match.nextSession) {
      const next = match.nextSession;
      if (next.resultStatus !== "PUBLISHED" && next.resultStatus !== "FINALIZED") {
        const nextFinalistIds = new Set(next.participants.map((participant) => participant.finalistId));
        const allFromThisWave = qualifiedFinalistIds.every((id) => nextFinalistIds.has(id));
        if (allFromThisWave && next.participants.length === qualifiedFinalistIds.length) {
          await tx.matchParticipant.deleteMany({ where: { matchId: next.id } });
        }
      }
    }

    await tx.matchParticipant.updateMany({
      where: { matchId: match.id },
      data: {
        status: "ACTIVE",
        rank: null,
        aggregateScore: null,
        tieBreakScore: null,
        qualifiedAt: null,
      },
    });
    await tx.matchSessionVerdict.deleteMany({ where: { matchId: match.id } });

    await tx.match.update({
      where: { id: match.id },
      data: {
        resultStatus: "OPEN",
        finalizedAt: null,
        finalizedById: null,
        winnerId: match.qualificationCount === 1 ? null : match.winnerId,
        status: match.status === "COMPLETED" ? "SCORING" : match.status,
        version: { increment: 1 },
      },
    });
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "finals.session_reopen",
    entityType: "Match",
    entityId: params.matchId,
    reason,
  });
}

export async function previewSessionRanking(matchId: string) {
  const match = await prisma.match.findUniqueOrThrow({
    where: { id: matchId },
    include: matchSessionInclude,
  });
  if (match.format !== "GROUP_RANKING") {
    throw new Error("Chỉ preview session thể thức xếp hạng.");
  }
  const { rubric, tieBreakCode, tieBreakCriterionId, settings } = await resolveSessionRubric(match);
  const judgeScores = buildJudgeScoreInputs(match, tieBreakCriterionId);
  const manualIds = match.sessionVerdict
    ? (match.sessionVerdict.qualifiedFinalistIds as string[])
    : undefined;
  const ranking = rankFinalSessionParticipants({
    participants: match.participants.map((participant) => ({
      participantId: participant.id,
      finalistId: participant.finalistId,
      displayOrder: participant.displayOrder,
      status: participant.status,
    })),
    judgeScores,
    qualificationCount: match.qualificationCount ?? 0,
    manualQualifiedFinalistIds: manualIds,
  });
  const judgingComplete = sessionJudgingIsComplete({
    activeFinalistIds: activeFinalistIds(match),
    judgeAssignmentStatuses: match.judgeAssignments.map((assignment) => assignment.status),
    judgeScores,
    requiredJudgeCount: settings.numberOfJudgesPerMatch,
    assignedJudgeCount: match.judgeAssignments.length,
  });
  return {
    match,
    rubric,
    tieBreakCode,
    settings,
    judgingComplete,
    ranking,
    lockedRubricVersion: rubric.versionNumber,
  };
}

export async function ensureGroupRankingSessionTimers(matchId: string) {
  const match = await prisma.match.findUniqueOrThrow({
    where: { id: matchId },
    include: { competition: true },
  });
  const settings = parseCompetitionSettings(match.competition.settings);
  const existing = await prisma.timerSession.count({ where: { matchId } });
  if (existing > 0) return;
  await prisma.timerSession.createMany({
    data: [
      {
        matchId,
        kind: "SPRINT",
        durationSeconds: settings.sprintDurationSeconds,
        remainingSnapshot: settings.sprintDurationSeconds,
      },
      {
        matchId,
        kind: "PITCH",
        durationSeconds: settings.pitchDurationSeconds,
        remainingSnapshot: settings.pitchDurationSeconds,
      },
      {
        matchId,
        kind: "VERDICT",
        durationSeconds: settings.verdictDurationSeconds,
        remainingSnapshot: settings.verdictDurationSeconds,
      },
    ],
  });
}

export function listRequiredFinalistIdsForJudging(match: {
  format: MatchFormat;
  competitorAId: string | null;
  competitorBId: string | null;
  participants: Array<{ finalistId: string; status: MatchParticipantStatus }>;
}): string[] {
  if (match.format === "GROUP_RANKING") {
    return match.participants
      .filter((participant) => participant.status === "ACTIVE")
      .map((participant) => participant.finalistId);
  }
  return [match.competitorAId, match.competitorBId].filter((id): id is string => Boolean(id));
}
