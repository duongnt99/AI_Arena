/**
 * Targeted rollback: accidental production GROUP_RANKING finals test (2026-09-21).
 * Does NOT touch users, teams, registrations (rows), submissions, or audition reviews.
 *
 * On server (after fresh pg_dump + gzip -t):
 *   pnpm exec tsx scripts/rollback-accidental-finals-20260921.ts --dry-run
 *   CONFIRM_FINALS_INCIDENT_ROLLBACK=YES pnpm exec tsx scripts/rollback-accidental-finals-20260921.ts --execute
 *
 * Optional env:
 *   EXPECTED_COMPETITION_ID — default production AI Arena Vietnam id
 *   ROLLBACK_ACTOR_USER_ID — audit log actor (admin user id)
 *   RESTORE_CURRENT_ROUND_ID — pre-incident settings.currentRoundId
 *   SELECTION_SNAPSHOT_SINCE — ISO timestamp (UTC) for incident SelectionSnapshots
 */
import "dotenv/config";
import { MatchFormat, Prisma, PrismaClient } from "@prisma/client";
import { parseCompetitionSettings } from "../src/config/competition-settings";

const prisma = new PrismaClient();

const DEFAULT_COMPETITION_ID = "cmtsib7n80000qp1amj8kjrwg";
const EXPECTED_MATCH_CODES = ["CK-V1", "CK-V2", "CK-V3"] as const;
const DEFAULT_RESTORE_CURRENT_ROUND_ID = "cmtx1exmm002hofdgq6tnns8c";
const DEFAULT_SELECTION_SNAPSHOT_SINCE = new Date("2026-09-21T07:00:00.000Z");

/** Eight teams locked at finalist.lock_selection (Night Vibe excluded). */
const LOCKED_REGISTRATION_IDS = [
  "cmu2774a9006emv1nb4e4p1by",
  "cmu7xexwk00g8qm1mx0op9kbk",
  "cmu2gzrza006atg1nxbpalaxx",
  "cmu48jbl8009yo71k5zayws1h",
  "cmu8711nm00i5qm1m7yjryfll",
  "cmu2a1pog002ala1l48pdcuzu",
  "cmu5075hc0026pp1nm2harrbz",
  "cmu23rrcm001sl31m14hhjpba",
] as const;

const RESTORE_REGISTRATION_STATUS = "SUBMITTED" as const;

type BaselineCounts = Record<string, number>;

async function baselineCounts(competitionId: string): Promise<BaselineCounts> {
  const regWhere = { competitionId };
  return {
    users: await prisma.user.count({ where: { deletedAt: null } }),
    teams: await prisma.team.count(),
    registrations: await prisma.registration.count({ where: regWhere }),
    submissions: await prisma.submission.count({ where: { registration: regWhere } }),
    reviews: await prisma.review.count({
      where: { assignment: { competitionId } },
    }),
    finalists: await prisma.finalist.count({ where: { competitionId } }),
    group_ranking_matches: await prisma.match.count({
      where: { competitionId, format: MatchFormat.GROUP_RANKING },
    }),
    judge_scores: await prisma.judgeScore.count({
      where: { match: { competitionId, format: MatchFormat.GROUP_RANKING } },
    }),
  };
}

async function loadScope(competitionId: string) {
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: competitionId },
    select: { id: true, name: true, isRehearsal: true, settings: true, version: true },
  });
  if (competition.isRehearsal) {
    throw new Error("Competition is rehearsal; aborting.");
  }

  const matches = await prisma.match.findMany({
    where: { competitionId, format: MatchFormat.GROUP_RANKING },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      status: true,
      resultStatus: true,
      createdAt: true,
      roundId: true,
    },
  });

  const codes = matches.map((m) => m.code).sort();
  const expected = [...EXPECTED_MATCH_CODES].sort();
  if (codes.length !== expected.length || codes.some((c, i) => c !== expected[i])) {
    throw new Error(
      `Unexpected GROUP_RANKING matches: found [${codes.join(", ")}], expected [${expected.join(", ")}].`,
    );
  }

  const matchIds = matches.map((m) => m.id);

  const finalists = await prisma.finalist.findMany({
    where: { competitionId },
    orderBy: { selectedAt: "asc" },
    select: {
      id: true,
      registrationId: true,
      published: true,
      selectedAt: true,
      registration: { select: { status: true, teamId: true } },
    },
  });

  const selectionSnapshots = await prisma.selectionSnapshot.findMany({
    where: {
      competitionId,
      lockedAt: { gte: selectionSnapshotSince() },
    },
    orderBy: { lockedAt: "asc" },
    select: { id: true, lockedAt: true, publishedAt: true },
  });

  const [
    judgeScoreItems,
    judgeScores,
    judgeAssignments,
    timerSessions,
    verdicts,
    snapshots,
    screenShares,
    participants,
    twists,
    internalNotes,
  ] = await Promise.all([
    prisma.judgeScoreItem.count({
      where: { judgeScore: { matchId: { in: matchIds } } },
    }),
    prisma.judgeScore.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true, matchId: true },
    }),
    prisma.judgeAssignment.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true, matchId: true, judgeId: true },
    }),
    prisma.timerSession.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true, matchId: true },
    }),
    prisma.matchSessionVerdict.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true, matchId: true },
    }),
    prisma.matchResultSnapshot.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true, matchId: true, version: true },
    }),
    prisma.screenShareSession.findMany({
      where: { contestSessionId: { in: matchIds } },
      select: { id: true },
    }),
    prisma.matchParticipant.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true, matchId: true, finalistId: true },
    }),
    prisma.onStageTwist.findMany({
      where: { matchId: { in: matchIds } },
      select: { id: true },
    }),
    prisma.internalNote.findMany({
      where: { contestSessionId: { in: matchIds } },
      select: { id: true },
    }),
  ]);

  const settings = parseCompetitionSettings(competition.settings);
  const registrationRows = await prisma.registration.findMany({
    where: {
      id: {
        in: [
          ...LOCKED_REGISTRATION_IDS,
          ...finalists.map((f) => f.registrationId),
        ],
      },
    },
    select: { id: true, status: true },
  });

  return {
    competition,
    matches,
    matchIds,
    finalists,
    selectionSnapshots,
    deleteCounts: {
      judgeScoreItems,
      judgeScores: judgeScores.length,
      judgeAssignments: judgeAssignments.length,
      timerSessions: timerSessions.length,
      matchSessionVerdicts: verdicts.length,
      matchResultSnapshots: snapshots.length,
      screenShareSessions: screenShares.length,
      matchParticipants: participants.length,
      onStageTwists: twists.length,
      internalNotes: internalNotes.length,
      matches: matches.length,
      finalists: finalists.length,
      selectionSnapshots: selectionSnapshots.length,
    },
    ids: {
      judgeScoreIds: judgeScores.map((r) => r.id),
      judgeAssignmentIds: judgeAssignments.map((r) => r.id),
      timerSessionIds: timerSessions.map((r) => r.id),
      verdictIds: verdicts.map((r) => r.id),
      snapshotIds: snapshots.map((r) => r.id),
      screenShareIds: screenShares.map((r) => r.id),
      participantIds: participants.map((r) => r.id),
      twistIds: twists.map((r) => r.id),
      internalNoteIds: internalNotes.map((r) => r.id),
      finalistIds: finalists.map((f) => f.id),
      selectionSnapshotIds: selectionSnapshots.map((s) => s.id),
    },
    settingsBefore: {
      currentMatchId: settings.currentMatchId,
      currentRoundId: settings.currentRoundId,
      finalsLockedRubricId: settings.finalsLockedRubricId,
      finalsLockedRubricVersionNumber: settings.finalsLockedRubricVersionNumber,
      finalistPublicationEnabled: settings.finalistPublicationEnabled,
      finalScoringEnabled: settings.finalScoringEnabled,
    },
    settingsAfter: {
      currentMatchId: null,
      currentRoundId: restoreCurrentRoundId(),
      finalsLockedRubricId: null,
      finalsLockedRubricVersionNumber: null,
    },
    registrationUpdates: registrationRows.map((r) => ({
      id: r.id,
      current: r.status,
      proposed: RESTORE_REGISTRATION_STATUS,
    })),
  };
}

function selectionSnapshotSince(): Date {
  const raw = process.env.SELECTION_SNAPSHOT_SINCE;
  return raw ? new Date(raw) : DEFAULT_SELECTION_SNAPSHOT_SINCE;
}

function restoreCurrentRoundId(): string {
  return process.env.RESTORE_CURRENT_ROUND_ID ?? DEFAULT_RESTORE_CURRENT_ROUND_ID;
}

function competitionId(): string {
  return process.env.EXPECTED_COMPETITION_ID ?? DEFAULT_COMPETITION_ID;
}

function printDryRun(scope: Awaited<ReturnType<typeof loadScope>>, baseline: BaselineCounts) {
  console.log("=== FINALS INCIDENT ROLLBACK — DRY RUN ===\n");
  console.log("Competition:", scope.competition.id, scope.competition.name);
  console.log("\n--- Baseline (must be unchanged after rollback) ---");
  console.log(JSON.stringify(baseline, null, 2));
  console.log("\n--- Matches to DELETE ---");
  for (const m of scope.matches) {
    console.log(`  ${m.code}  ${m.id}  status=${m.status}  result=${m.resultStatus}`);
  }
  console.log("\n--- DELETE counts ---");
  console.log(JSON.stringify(scope.deleteCounts, null, 2));
  console.log("\n--- ID lists ---");
  console.log(JSON.stringify(scope.ids, null, 2));
  console.log("\n--- Registration status UPDATE ---");
  for (const row of scope.registrationUpdates) {
    console.log(`  ${row.id}: ${row.current} → ${row.proposed}`);
  }
  console.log("\n--- Competition settings UPDATE ---");
  console.log("  before:", JSON.stringify(scope.settingsBefore));
  console.log("  after: ", JSON.stringify(scope.settingsAfter));
  console.log("\n--- Finalists (all rows for competition) ---");
  for (const f of scope.finalists) {
    console.log(
      `  ${f.id} reg=${f.registrationId} published=${f.published} regStatus=${f.registration.status}`,
    );
  }
  console.log("\n--- SelectionSnapshots (incident window) ---");
  for (const s of scope.selectionSnapshots) {
    console.log(`  ${s.id} lockedAt=${s.lockedAt.toISOString()} publishedAt=${s.publishedAt?.toISOString() ?? "null"}`);
  }
  console.log("\nNotifications / email: not auto-deleted (query manually if needed).");
  console.log("\nExecute: CONFIRM_FINALS_INCIDENT_ROLLBACK=YES pnpm exec tsx scripts/rollback-accidental-finals-20260921.ts --execute");
}

async function executeRollback(scope: Awaited<ReturnType<typeof loadScope>>, baseline: BaselineCounts) {
  if (process.env.CONFIRM_FINALS_INCIDENT_ROLLBACK !== "YES") {
    throw new Error('Set CONFIRM_FINALS_INCIDENT_ROLLBACK=YES to execute.');
  }

  const matchIds = scope.matchIds;
  const competitionId = scope.competition.id;
  const actorUserId = process.env.ROLLBACK_ACTOR_USER_ID ?? null;

  const deleted = await prisma.$transaction(async (tx) => {
    const counts: Record<string, number> = {};

    counts.judgeScoreItem = (
      await tx.judgeScoreItem.deleteMany({
        where: { judgeScore: { matchId: { in: matchIds } } },
      })
    ).count;
    counts.judgeScore = (await tx.judgeScore.deleteMany({ where: { matchId: { in: matchIds } } })).count;
    counts.judgeAssignment = (
      await tx.judgeAssignment.deleteMany({ where: { matchId: { in: matchIds } } })
    ).count;
    counts.timerSession = (await tx.timerSession.deleteMany({ where: { matchId: { in: matchIds } } })).count;
    counts.matchSessionVerdict = (
      await tx.matchSessionVerdict.deleteMany({ where: { matchId: { in: matchIds } } })
    ).count;
    counts.matchResultSnapshot = (
      await tx.matchResultSnapshot.deleteMany({ where: { matchId: { in: matchIds } } })
    ).count;
    counts.screenShareSession = (
      await tx.screenShareSession.deleteMany({ where: { contestSessionId: { in: matchIds } } })
    ).count;
    counts.onStageTwist = (await tx.onStageTwist.deleteMany({ where: { matchId: { in: matchIds } } })).count;
    counts.internalNote = (
      await tx.internalNote.deleteMany({ where: { contestSessionId: { in: matchIds } } })
    ).count;
    counts.matchParticipant = (
      await tx.matchParticipant.deleteMany({ where: { matchId: { in: matchIds } } })
    ).count;

    await tx.match.updateMany({
      where: { id: { in: matchIds } },
      data: {
        nextSessionMatchId: null,
        nextMatchId: null,
        presentationParticipantId: null,
        winnerId: null,
        competitorAId: null,
        competitorBId: null,
      },
    });
    counts.match = (await tx.match.deleteMany({ where: { id: { in: matchIds } } })).count;

    counts.finalist = (
      await tx.finalist.deleteMany({
        where: { competitionId },
      })
    ).count;

    counts.selectionSnapshot = (
      await tx.selectionSnapshot.deleteMany({
        where: { id: { in: scope.ids.selectionSnapshotIds } },
      })
    ).count;

    const settings = parseCompetitionSettings(scope.competition.settings);
    const nextSettings = {
      ...settings,
      currentMatchId: null,
      currentRoundId: restoreCurrentRoundId(),
      finalsLockedRubricId: null,
      finalsLockedRubricVersionNumber: null,
    };
    await tx.competition.update({
      where: { id: competitionId },
      data: {
        settings: nextSettings as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
    });

    const regIds = scope.registrationUpdates.map((r) => r.id);
    counts.registrationStatus = (
      await tx.registration.updateMany({
        where: { id: { in: regIds } },
        data: { status: RESTORE_REGISTRATION_STATUS },
      })
    ).count;

    await tx.finalRound.updateMany({
      where: { competitionId, order: 1 },
      data: { status: "DRAFT" },
    });

    await tx.auditLog.create({
      data: {
        competitionId,
        actorUserId,
        action: "incident.rollback_accidental_group_ranking_finals",
        entityType: "Competition",
        entityId: competitionId,
        reason:
          "Targeted rollback of accidental 2026-09-21 production GROUP_RANKING finals test; preserves teams, registrations, audition data.",
        before: {
          matchIds,
          settings: scope.settingsBefore,
          registrationStatuses: scope.registrationUpdates,
          deletedCounts: scope.deleteCounts,
        },
        after: {
          settings: scope.settingsAfter,
          registrationStatus: RESTORE_REGISTRATION_STATUS,
        },
      },
    });

    return counts;
  });

  const after = await baselineCounts(competitionId);
  console.log("=== ROLLBACK EXECUTED ===\n");
  console.log("Deleted per table:", JSON.stringify(deleted, null, 2));
  console.log("\nBaseline before:", JSON.stringify(baseline, null, 2));
  console.log("Baseline after: ", JSON.stringify(after, null, 2));

  const unchanged =
    baseline.users === after.users &&
    baseline.teams === after.teams &&
    baseline.registrations === after.registrations &&
    baseline.submissions === after.submissions &&
    baseline.reviews === after.reviews;
  console.log("\nCore counts unchanged:", unchanged ? "YES" : "NO — INVESTIGATE");
  console.log("Accidental finalists remaining:", after.finalists);
  console.log("Accidental GROUP_RANKING matches:", after.group_ranking_matches);
  console.log("Accidental finals judge scores:", after.judge_scores);
}

async function main() {
  const mode = process.argv.includes("--execute") ? "execute" : "dry-run";
  const cid = competitionId();
  const baseline = await baselineCounts(cid);
  const scope = await loadScope(cid);
  printDryRun(scope, baseline);
  if (mode === "execute") {
    await executeRollback(scope, baseline);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
