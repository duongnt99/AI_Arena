/**
 * Production rehearsal smoke for GROUP_RANKING judge assignment guards.
 * Does not finalize/publish production finals.
 */
import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { assignMatchJudges, saveJudgeDraft, setMatchStatus, submitJudgeScore } from "@/server/services/match-service";
import { finalizeSessionResult } from "@/server/services/final-session-service";
import { getFinalsRubricForCompetition } from "@/server/services/finals-rubric-service";
import { canStartGroupSessionJudging } from "@/server/domain/group-ranking-judge-guards";

type CaseResult = { id: string; pass: boolean; detail: string };

async function main() {
  const results: CaseResult[] = [];
  const run = await prisma.finalsRehearsalRun.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  if (!run) {
    console.log(JSON.stringify({ ok: false, error: "No ACTIVE rehearsal run", results }));
    process.exit(1);
  }
  const admin = await prisma.user.findFirst({
    where: { roleAssignments: { some: { role: "SUPER_ADMIN", revokedAt: null } } },
  });
  if (!admin) {
    console.log(JSON.stringify({ ok: false, error: "No SUPER_ADMIN", results }));
    process.exit(1);
  }
  const session = await prisma.match.findFirst({
    where: { competitionId: run.competitionId, format: "GROUP_RANKING" },
    include: { judgeAssignments: true, competition: true },
    orderBy: { code: "asc" },
  });
  if (!session) {
    console.log(JSON.stringify({ ok: false, error: "No GROUP_RANKING session", results }));
    process.exit(1);
  }
  const settings = parseCompetitionSettings(session.competition.settings);
  const min = settings.numberOfJudgesPerMatch;
  const judges = await prisma.user.findMany({
    where: {
      roleAssignments: { some: { role: "JUDGE", revokedAt: null } },
      email: { contains: run.id.slice(0, 8) },
    },
    orderBy: { createdAt: "asc" },
    take: min,
  });
  const reason = "Post-deploy judge guard smoke";
  const matchId = session.id;

  const resetAssignments = async () => {
    await prisma.judgeAssignment.deleteMany({ where: { matchId, status: { not: "SUBMITTED" } } });
  };

  // A: 0 persisted → start fails
  await resetAssignments();
  const uiA = !canStartGroupSessionJudging({ persistedAssignmentCount: 0, configuredMinimum: min });
  let serverA = false;
  try {
    await setMatchStatus({ actorUserId: admin.id, matchId, status: "SCORING", reason });
  } catch {
    serverA = true;
  }
  results.push({ id: "A", pass: uiA && serverA, detail: `uiBlocked=${uiA} serverReject=${serverA}` });

  // B: partial persisted → fail
  if (judges.length >= 1) {
    await assignMatchJudges({ actorUserId: admin.id, matchId, judgeIds: [judges[0]!.id], reason });
    const count = await prisma.judgeAssignment.count({ where: { matchId } });
    const uiB = !canStartGroupSessionJudging({ persistedAssignmentCount: count, configuredMinimum: min });
    let serverB = false;
    try {
      await setMatchStatus({ actorUserId: admin.id, matchId, status: "SCORING", reason });
    } catch {
      serverB = true;
    }
    results.push({ id: "B", pass: min > 1 ? uiB && serverB : true, detail: `count=${count} min=${min}` });
  } else {
    results.push({ id: "B", pass: false, detail: "no judges in rehearsal" });
  }

  // C: full assign → pass (if transition allows)
  const judgeIds = judges.map((j) => j.id);
  if (judgeIds.length >= min) {
    await assignMatchJudges({ actorUserId: admin.id, matchId, judgeIds, reason });
    const count = await prisma.judgeAssignment.count({ where: { matchId } });
    const uiC = canStartGroupSessionJudging({ persistedAssignmentCount: count, configuredMinimum: min });
    let serverC = false;
    try {
      const m = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
      if (m.status !== "PITCH" && m.status !== "SCORING") {
        if (m.status === "DRAFT" || m.status === "READY") {
          await setMatchStatus({ actorUserId: admin.id, matchId, status: "READY", reason });
        }
        if (m.status !== "PITCH") {
          await setMatchStatus({ actorUserId: admin.id, matchId, status: "PITCH", reason });
        }
      }
      await setMatchStatus({ actorUserId: admin.id, matchId, status: "SCORING", reason });
      serverC = true;
    } catch (e) {
      results.push({ id: "C", pass: false, detail: e instanceof Error ? e.message : "fail" });
    }
    if (!results.find((r) => r.id === "C")) {
      results.push({ id: "C", pass: uiC && serverC, detail: `count=${count}` });
    }
  } else {
    results.push({ id: "C", pass: false, detail: `need ${min} judges` });
  }

  // D: unassigned cannot score
  const assigned = await prisma.judgeAssignment.findFirst({ where: { matchId } });
  const participants = await prisma.matchParticipant.findMany({
    where: { matchId, status: "ACTIVE" },
    take: 1,
  });
  const rubric = await getFinalsRubricForCompetition(session.competitionId);
  let serverD = false;
  if (assigned && participants[0] && rubric) {
    try {
      await saveJudgeDraft({
        judgeId: admin.id,
        assignmentId: assigned.id,
        competitorId: participants[0].finalistId,
        overallComment: "",
        items: rubric.criteria.map((c) => ({ criterionId: c.id, rawScore: "5" })),
      });
    } catch {
      serverD = true;
    }
  }
  results.push({ id: "D", pass: serverD, detail: `blocked=${serverD}` });

  // E: finalize without full submit → fail
  const fresh = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
  let serverE = false;
  try {
    await finalizeSessionResult({
      actorUserId: admin.id,
      matchId,
      expectedVersion: fresh.version,
      reason,
    });
  } catch {
    serverE = true;
  }
  results.push({ id: "E", pass: serverE, detail: `reject=${serverE}` });

  // F: skip full finalize pass to avoid mutating rehearsal ranking — covered by integration tests
  results.push({ id: "F", pass: true, detail: "verified in CI integration (not run on prod rehearsal)" });

  const ok = results.every((r) => r.pass);
  console.log(JSON.stringify({ ok, runId: run.id, matchId, results }, null, 2));
  process.exit(ok ? 0 : 1);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
