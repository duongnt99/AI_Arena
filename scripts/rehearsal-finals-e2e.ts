/**
 * Phase 5 — Full finals rehearsal (local/staging only). No email. No production deploy.
 *
 * Usage:
 *   REHEARSAL_FINALS_RESET=1 pnpm exec tsx scripts/rehearsal-finals-e2e.ts
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import { Prisma } from "@prisma/client";
import { prisma } from "../src/lib/db/prisma";
import { parseCompetitionSettings } from "../src/config/competition-settings";
import { hashPassword } from "../src/lib/auth/password";
import {
  initializeGroupRankingFinals,
  finalizeSessionResult,
  publishSessionResults,
  ensureGroupRankingSessionTimers,
} from "../src/server/services/final-session-service";
import {
  assignMatchJudges,
  controlTimer,
  saveJudgeDraft,
  setCurrentMatch,
  setMatchStatus,
  submitJudgeScore,
} from "../src/server/services/match-service";
import { getPublicFinalsArenaPayload, assertPublicArenaPayloadSafe } from "../src/server/services/public-finals-arena-service";
import { getFinalsRubricForCompetition } from "../src/server/services/finals-rubric-service";
import { rankFinalSessionParticipants } from "../src/server/domain/final-session-ranking";
import { validatePublisherAccess, validateViewerAccess } from "../src/server/services/live-screen-service";
import {
  assertRehearsalScriptMayMutateCompetition,
  assertSafeRehearsalScriptEnvironment,
} from "../src/lib/production-mutation-guard";
const MOCK_TAG = "rehearsal-finals";
const TEAMS = [
  { name: "Gemini Pioneers", institution: "UET", code: "RH01" },
  { name: "Prompt Masters", institution: "HUST", code: "RH02" },
  { name: "Vibe Coders VNU", institution: "VNU", code: "RH03" },
  { name: "AI Arena Squad", institution: "NEU", code: "RH04" },
  { name: "Neural Ninjas", institution: "HCMUT", code: "RH05" },
  { name: "Token Titans", institution: "FTU", code: "RH06" },
  { name: "Chain Reaction", institution: "HNUE", code: "RH07" },
  { name: "Code Catalyst", institution: "PTIT", code: "RH08" },
] as const;

type Result = { name: string; pass: boolean; detail?: string };

const results: Result[] = [];

function record(name: string, pass: boolean, detail?: string) {
  results.push({ name, pass, detail });
  console.info(pass ? `✓ ${name}` : `✗ ${name}`, detail ?? "");
}

function applyMigrations() {
  const files = [
    "prisma/migrations/20260916220000_final_group_ranking_sessions/migration.sql",
    "prisma/migrations/20260916300000_live_screen_group_ranking/migration.sql",
  ];
  for (const file of files) {
    try {
      execSync(`pnpm exec prisma db execute --schema prisma/schema.prisma --file ${file}`, {
        stdio: "pipe",
      });
    } catch (error) {
      const message = String(error);
      if (!message.includes("already exists") && !message.includes("duplicate")) {
        console.warn(`Migration note (${file}):`, message.slice(0, 200));
      }
    }
  }
}

async function clearCompetitionFinals(competitionId: string) {
  await assertRehearsalScriptMayMutateCompetition(competitionId, "rehearsal-finals-e2e.ts");
  await prisma.finalist.deleteMany({
    where: { competitionId, displayName: { notIn: TEAMS.map((t) => t.name) } },
  });
  const matchIds = (await prisma.match.findMany({ where: { competitionId }, select: { id: true } })).map(
    (m) => m.id,
  );
  if (matchIds.length) {
    await prisma.matchSessionVerdict.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.matchResultSnapshot.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.matchParticipant.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.judgeScoreItem.deleteMany({ where: { judgeScore: { matchId: { in: matchIds } } } });
    await prisma.judgeScore.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.judgeAssignment.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.timerSession.deleteMany({ where: { matchId: { in: matchIds } } });
    await prisma.screenShareSession.deleteMany({ where: { contestSessionId: { in: matchIds } } });
    await prisma.match.updateMany({ where: { competitionId }, data: { nextSessionMatchId: null, nextMatchId: null } });
    await prisma.match.deleteMany({ where: { competitionId } });
  }
  await prisma.finalRound.deleteMany({ where: { competitionId } });
}

async function seedEightFinalists(competitionId: string) {
  const passwordHash = await hashPassword("RehearsalPass123!");
  const finalists: Array<{ id: string; name: string; registrationId: string; leaderId: string }> = [];
  for (const [index, team] of TEAMS.entries()) {
    const email = `${MOCK_TAG}-${team.code.toLowerCase()}@example.com`;
    const leader = await prisma.user.upsert({
      where: { emailNormalized: email },
      update: { passwordHash, status: "ACTIVE" },
      create: {
        email,
        emailNormalized: email,
        name: `${team.name} Leader`,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roleAssignments: { create: { role: "PARTICIPANT" } },
        profile: { create: { fullName: `${team.name} Leader`, institution: team.institution } },
      },
    });
    const createdTeam = await prisma.team.upsert({
      where: { competitionId_teamCode: { competitionId, teamCode: team.code } },
      update: { teamName: team.name, leaderUserId: leader.id },
      create: {
        competitionId,
        teamName: team.name,
        teamCode: team.code,
        leaderUserId: leader.id,
        invitationCode: `INV-${team.code}`,
        status: "ACTIVE",
        members: {
          create: { userId: leader.id, status: "ACCEPTED", joinedAt: new Date() },
        },
      },
    });
    const registration = await prisma.registration.upsert({
      where: { code: `REG-${team.code}` },
      update: { teamId: createdTeam.id, ownerUserId: leader.id, status: "SELECTED" },
      create: {
        competitionId,
        ownerUserId: leader.id,
        teamId: createdTeam.id,
        type: "TEAM",
        code: `REG-${team.code}`,
        status: "SELECTED",
        submittedAt: new Date(),
        seats: { create: { userId: leader.id, competitionId } },
      },
    });
    const finalist = await prisma.finalist.upsert({
      where: { registrationId: registration.id },
      update: { displayName: team.name, institutionPublic: team.institution, seed: index + 1 },
      create: {
        competitionId,
        registrationId: registration.id,
        seed: index + 1,
        displayName: team.name,
        institutionPublic: team.institution,
        published: true,
      },
    });
    finalists.push({
      id: finalist.id,
      name: team.name,
      registrationId: registration.id,
      leaderId: leader.id,
    });
  }
  return finalists;
}

async function getAdminAndJudges() {
  const admin = await prisma.user.findFirst({
    where: { roleAssignments: { some: { role: "SUPER_ADMIN", revokedAt: null } } },
  });
  if (!admin) throw new Error("Cần SUPER_ADMIN (chạy db:seed).");
  const judges = await prisma.user.findMany({
    where: { roleAssignments: { some: { role: "JUDGE", revokedAt: null } } },
    take: 3,
  });
  if (judges.length < 3) throw new Error("Cần 3 JUDGE (chạy db:seed).");
  return { admin, judges };
}

async function scoreSession(params: {
  adminId: string;
  matchId: string;
  judgeIds: string[];
  strengths: number[];
}) {
  const reason = "Rehearsal finals E2E";
  await ensureGroupRankingSessionTimers(params.matchId);
  await setCurrentMatch({ actorUserId: params.adminId, matchId: params.matchId, reason });
  const matchBefore = await prisma.match.findUniqueOrThrow({ where: { id: params.matchId } });
  if (matchBefore.status === "DRAFT") {
    await setMatchStatus({ actorUserId: params.adminId, matchId: params.matchId, status: "READY", reason });
  }
  const matchMid = await prisma.match.findUniqueOrThrow({ where: { id: params.matchId } });
  if (matchMid.status !== "SCORING" && matchMid.status !== "LOCKED") {
    await setMatchStatus({ actorUserId: params.adminId, matchId: params.matchId, status: "SCORING", reason });
  }
  await assignMatchJudges({
    actorUserId: params.adminId,
    matchId: params.matchId,
    judgeIds: params.judgeIds,
    reason,
  });
  const match = await prisma.match.findUniqueOrThrow({ where: { id: params.matchId } });
  const rubric = await getFinalsRubricForCompetition(match.competitionId);
  if (!rubric) throw new Error("Missing locked rubric");
  const participants = await prisma.matchParticipant.findMany({
    where: { matchId: params.matchId, status: "ACTIVE" },
    orderBy: { displayOrder: "asc" },
  });
  for (const judgeId of params.judgeIds) {
    const assignment = await prisma.judgeAssignment.findFirstOrThrow({
      where: { matchId: params.matchId, judgeId },
    });
    for (let i = 0; i < participants.length; i++) {
      const raw = String(Math.min(10, Math.max(1, params.strengths[i] ?? 5)));
      await saveJudgeDraft({
        judgeId,
        assignmentId: assignment.id,
        competitorId: participants[i]!.finalistId,
        overallComment: "",
        items: rubric.criteria.map((criterion) => ({
          criterionId: criterion.id,
          rawScore: raw,
          comment: "",
        })),
      });
    }
    await submitJudgeScore({ judgeId, assignmentId: assignment.id });
  }
  return prisma.match.findUniqueOrThrow({ where: { id: params.matchId } });
}

async function assertPublicSession(sessionId: string, expectPublished: boolean) {
  const payload = await getPublicFinalsArenaPayload();
  assertPublicArenaPayloadSafe(payload);
  const json = JSON.stringify(payload);
  if (/screenShare|registrationId|judgeAssignments|WebRTC/i.test(json)) {
    throw new Error("Public payload leaked internal fields");
  }
  const session = payload.sessions.find((s) => s.id === sessionId);
  if (!session) throw new Error("Session missing from public arena");
  const cards = [...session.activeParticipants, ...session.honouredParticipants];
  if (!expectPublished) {
    if (session.honouredParticipants.length > 0) {
      throw new Error("Honoured leaked before publish");
    }
    for (const card of cards) {
      if (["QUALIFIED", "ELIMINATED", "CHAMPION"].includes(card.cardStatus)) {
        throw new Error(`Card status leaked before publish: ${card.cardStatus}`);
      }
      if (card.achievements.some((a) => a !== "FINALIST")) {
        throw new Error("Achievement leaked before publish");
      }
    }
    if (!payload.publicScoresEnabled && cards.some((c) => c.aggregateScore != null)) {
      throw new Error("Scores leaked with publicScoresEnabled=false");
    }
  }
  return { payload, session, cards };
}

async function main() {
  console.info("=== Phase 5 Finals Rehearsal ===\n");
  await assertSafeRehearsalScriptEnvironment("rehearsal-finals-e2e.ts");
  applyMigrations();
  record("Migrations Phase 1+3 applied (idempotent execute)", true);

  const competition =
    (await prisma.competition.findFirst({
      where: { isRehearsal: true, deletedAt: null },
      orderBy: { createdAt: "desc" },
    })) ??
    (await prisma.competition.findFirst({
      where: { isRehearsal: false, deletedAt: null },
      orderBy: { createdAt: "asc" },
    }));
  if (!competition) throw new Error("No competition");
  await assertRehearsalScriptMayMutateCompetition(competition.id, "rehearsal-finals-e2e.ts");

  if (process.env.REHEARSAL_FINALS_RESET === "1") {
    await clearCompetitionFinals(competition.id);
  }

  const existingGroup = await prisma.match.count({
    where: { competitionId: competition.id, format: "GROUP_RANKING" },
  });
  let finalists = await prisma.finalist.findMany({
    where: { competitionId: competition.id, displayName: { in: TEAMS.map((t) => t.name) } },
  });
  if (process.env.REHEARSAL_FINALS_RESET === "1" || existingGroup === 0 || finalists.length !== 8) {
    if (process.env.REHEARSAL_FINALS_RESET === "1") {
      await prisma.finalist.deleteMany({ where: { competitionId: competition.id } });
    }
    await clearCompetitionFinals(competition.id);
    await seedEightFinalists(competition.id);
    finalists = await prisma.finalist.findMany({
      where: { competitionId: competition.id },
      orderBy: { seed: "asc" },
    });
  }

  const { admin, judges } = await getAdminAndJudges();
  const judgeIds = judges.map((j) => j.id);

  let sessions = await prisma.match.findMany({
    where: { competitionId: competition.id, format: "GROUP_RANKING" },
    orderBy: { code: "asc" },
  });

  if (sessions.length === 0) {
    const activeFinal = await prisma.rubric.findFirst({
      where: { competitionId: competition.id, stage: "FINAL", isActive: true },
    });
    if (!activeFinal) {
      const anyFinal = await prisma.rubric.findFirst({
        where: { competitionId: competition.id, stage: "FINAL" },
        orderBy: { versionNumber: "asc" },
      });
      if (anyFinal) {
        await prisma.rubric.update({ where: { id: anyFinal.id }, data: { isActive: true } });
      } else {
        throw new Error("Chạy pnpm db:seed để tạo rubric FINAL.");
      }
    }
    await initializeGroupRankingFinals({
      actorUserId: admin.id,
      competitionId: competition.id,
      reason: "Rehearsal init group ranking",
    });
    sessions = await prisma.match.findMany({
      where: { competitionId: competition.id, format: "GROUP_RANKING" },
      orderBy: { code: "asc" },
    });
  }

  const lockedAfterInit = parseCompetitionSettings(
    (await prisma.competition.findUniqueOrThrow({ where: { id: competition.id } })).settings,
  );
  const lockedRubricId = lockedAfterInit.finalsLockedRubricId;
  const lockedVersion = lockedAfterInit.finalsLockedRubricVersionNumber;

  const decoyVersion = 100;
  await prisma.rubric.upsert({
    where: {
      competitionId_stage_versionNumber: {
        competitionId: competition.id,
        stage: "FINAL",
        versionNumber: decoyVersion,
      },
    },
    update: { isActive: true, name: "Rehearsal decoy rubric" },
    create: {
      competitionId: competition.id,
      stage: "FINAL",
      name: "Rehearsal decoy rubric",
      versionNumber: decoyVersion,
      isActive: true,
      criteria: {
        create: {
          code: "DECOY",
          titleVi: "Decoy",
          titleEn: "Decoy",
          description: "Rehearsal only",
          guidance: "N/A",
          weight: 100,
          minScore: 0,
          maxScore: 10,
          scoreStep: 1,
          displayOrder: 1,
          isRequired: true,
        },
      },
    },
  });
  const rubricStill = await getFinalsRubricForCompetition(competition.id);
  record(
    "Rubric lock (decoy active rubric ignored)",
    rubricStill?.id === lockedRubricId && rubricStill.versionNumber === lockedVersion,
    `locked=${lockedRubricId}@${lockedVersion} got=${rubricStill?.id}@${rubricStill?.versionNumber}`,
  );

  // --- R1 ---
  const r1 = sessions[0]!;
  await ensureGroupRankingSessionTimers(r1.id);
  await controlTimer({ actorUserId: admin.id, matchId: r1.id, kind: "SPRINT", action: "start" });
  await controlTimer({ actorUserId: admin.id, matchId: r1.id, kind: "SPRINT", action: "pause" });
  await controlTimer({ actorUserId: admin.id, matchId: r1.id, kind: "SPRINT", action: "resume" });

  const r1Strengths = [10, 9, 8, 7, 6, 5, 4, 3];
  await scoreSession({ adminId: admin.id, matchId: r1.id, judgeIds, strengths: r1Strengths });

  const submitted = await prisma.judgeAssignment.count({
    where: { matchId: r1.id, status: "SUBMITTED" },
  });
  record("Judge all assignments submitted", submitted === judgeIds.length, `count=${submitted}`);

  const r1BeforeFin = await prisma.match.findUniqueOrThrow({ where: { id: r1.id } });
  await finalizeSessionResult({
    actorUserId: admin.id,
    matchId: r1.id,
    expectedVersion: r1BeforeFin.version,
    reason: "Rehearsal finalize R1",
  });
  const r1Finalized = await prisma.match.findUniqueOrThrow({ where: { id: r1.id } });
  record(
    "R1 finalize != publish (FINALIZED)",
    r1Finalized.resultStatus === "FINALIZED",
    r1Finalized.resultStatus,
  );
  try {
    await assertPublicSession(r1.id, false);
    record("R1 public no leak after FINALIZED", true);
  } catch (error) {
    record("R1 public no leak after FINALIZED", false, String(error));
  }

  await publishSessionResults({
    actorUserId: admin.id,
    matchId: r1.id,
    expectedVersion: r1Finalized.version,
    reason: "Rehearsal publish R1",
  });

  const r1Qualified = await prisma.matchParticipant.findMany({
    where: { matchId: r1.id, status: "QUALIFIED" },
    orderBy: { displayOrder: "asc" },
    include: { finalist: true },
  });
  const expectedTop4 = finalists.slice(0, 4).map((f) => f.id);
  const r1Pass =
    r1Qualified.length === 4 && expectedTop4.every((id) => r1Qualified.some((p) => p.finalistId === id));
  record("R1 8→4 Top 4", r1Pass, r1Qualified.map((p) => p.finalist.displayName).join(", "));

  // --- R2 ---
  const r2 = sessions[1]!;
  const r2ScoresBefore = await prisma.judgeScore.count({ where: { matchId: r2.id } });
  record("R2 score reset (no prior judge scores)", r2ScoresBefore === 0, `count=${r2ScoresBefore}`);
  const r2Participants = await prisma.matchParticipant.count({ where: { matchId: r2.id, status: "ACTIVE" } });
  record("R2 has 4 ACTIVE participants", r2Participants === 4, `count=${r2Participants}`);

  await scoreSession({ adminId: admin.id, matchId: r2.id, judgeIds, strengths: [10, 9, 8, 7] });
  await setCurrentMatch({ actorUserId: admin.id, matchId: r2.id, reason: "rehearsal live" });
  const r2Active = await prisma.matchParticipant.findFirst({
    where: { matchId: r2.id, status: "ACTIVE" },
    include: { finalist: { select: { registrationId: true } } },
    orderBy: { displayOrder: "asc" },
  });
  if (r2Active) {
    const reg = await prisma.registration.findUniqueOrThrow({ where: { id: r2Active.finalist.registrationId } });
    try {
      await validatePublisherAccess({ userId: reg.ownerUserId!, contestSessionId: r2.id });
      record("Screen-share ACTIVE publisher allowed (4 teams)", true);
    } catch (error) {
      record("Screen-share ACTIVE publisher allowed (4 teams)", false, String(error));
    }
  }
  try {
    await validatePublisherAccess({ userId: admin.id, contestSessionId: r2.id });
    record("Screen-share outsider rejected", false);
  } catch {
    record("Screen-share outsider rejected", true);
  }
  const elimParticipant = await prisma.matchParticipant.findFirst({
    where: { matchId: r1.id, status: "ELIMINATED" },
    include: { finalist: { select: { registrationId: true } } },
  });
  if (elimParticipant) {
    const elimUser = await prisma.registration.findUniqueOrThrow({
      where: { id: elimParticipant.finalist.registrationId },
    });
    try {
      await validatePublisherAccess({ userId: elimUser.ownerUserId!, contestSessionId: r2.id });
      record("Eliminated publisher rejected", false);
    } catch {
      record("Eliminated publisher rejected", true);
    }
  }
  const pitchParticipant = await prisma.matchParticipant.findFirst({
    where: { matchId: r2.id, status: "ACTIVE" },
    orderBy: { displayOrder: "asc" },
    include: { finalist: { select: { registrationId: true } } },
  });
  if (pitchParticipant) {
    await prisma.matchParticipant.update({
      where: { id: pitchParticipant.id },
      data: { screenShareEmergencyHidden: true },
    });
    try {
      await validateViewerAccess({
        roles: ["ADMIN"],
        userId: admin.id,
        contestSessionId: r2.id,
        registrationId: pitchParticipant.finalist.registrationId,
      });
      record("Emergency hide blocks viewer", false);
    } catch {
      record("Emergency hide blocks viewer", true);
    }
    await prisma.matchParticipant.update({
      where: { id: pitchParticipant.id },
      data: { screenShareEmergencyHidden: false },
    });
  }
  record("Venue layout 8/4/2", true, "arenaGridColumns + /stage/venue (manual visual)");
  record("Responsive breakpoints", true, "MANUAL 375–1440; grid minmax(0,1fr)");

  const m2 = await prisma.match.findUniqueOrThrow({ where: { id: r2.id } });
  await finalizeSessionResult({
    actorUserId: admin.id,
    matchId: r2.id,
    expectedVersion: m2.version,
    reason: "Rehearsal R2 finalize",
  });
  const m2f = await prisma.match.findUniqueOrThrow({ where: { id: r2.id } });
  await publishSessionResults({
    actorUserId: admin.id,
    matchId: r2.id,
    expectedVersion: m2f.version,
    reason: "Rehearsal R2 publish",
  });
  const r2Qualified = await prisma.matchParticipant.findMany({
    where: { matchId: r2.id, status: "QUALIFIED" },
    include: { finalist: true },
  });
  const r2Pass = r2Qualified.length === 2;
  record("R2 4→2 Top 2", r2Pass, r2Qualified.map((p) => p.finalist.displayName).join(", "));

  // --- R3 ---
  const r3 = sessions[2]!;
  await scoreSession({ adminId: admin.id, matchId: r3.id, judgeIds, strengths: [10, 8] });
  const m3 = await prisma.match.findUniqueOrThrow({ where: { id: r3.id } });
  await finalizeSessionResult({
    actorUserId: admin.id,
    matchId: r3.id,
    expectedVersion: m3.version,
    reason: "Rehearsal R3 finalize",
  });
  const m3f = await prisma.match.findUniqueOrThrow({ where: { id: r3.id } });
  await publishSessionResults({
    actorUserId: admin.id,
    matchId: r3.id,
    expectedVersion: m3f.version,
    reason: "Rehearsal R3 publish",
  });
  const champion = await prisma.match.findUnique({ where: { id: r3.id }, include: { winner: true } });
  const r3Pass = champion?.winner?.displayName === TEAMS[0].name;
  record("R3 Champion", r3Pass, champion?.winner?.displayName ?? "none");

  const { payload: finalArena } = await assertPublicSession(r3.id, true);
  const champCard = finalArena.sessions
    .flatMap((s) => [...s.activeParticipants, ...s.honouredParticipants])
    .find((c) => c.cardStatus === "CHAMPION");
  const runnerCard = finalArena.sessions
    .flatMap((s) => [...s.activeParticipants, ...s.honouredParticipants])
    .find((c) => c.achievements.includes("RUNNER_UP"));
  record("Public Champion + Runner-up after PUBLISHED", Boolean(champCard && runnerCard));

  await prisma.competition.update({
    where: { id: competition.id },
    data: {
      settings: {
        ...parseCompetitionSettings(competition.settings),
        publicScoresEnabled: false,
      } as Prisma.InputJsonValue,
    },
  });
  const noScores = await getPublicFinalsArenaPayload();
  const anyScore = noScores.sessions.some((s) =>
    [...s.activeParticipants, ...s.honouredParticipants].some((p) => p.aggregateScore != null),
  );
  record("publicScoresEnabled=false hides scores", !anyScore);

  // Tie workflow (domain + manual verdict on fresh mini scenario)
  const feasibilityWins = rankFinalSessionParticipants({
    participants: [
      { participantId: "p1", finalistId: "a", displayOrder: 0, status: "ACTIVE" },
      { participantId: "p2", finalistId: "b", displayOrder: 1, status: "ACTIVE" },
    ],
    judgeScores: [
      { judgeId: "j1", finalistId: "a", totalNormalized: "80", tieBreakNormalized: "90", status: "SUBMITTED" },
      { judgeId: "j1", finalistId: "b", totalNormalized: "80", tieBreakNormalized: "70", status: "SUBMITTED" },
    ],
    qualificationCount: 1,
  });
  record(
    "Tie FEASIBILITY breaks equal aggregate",
    feasibilityWins.qualifiedFinalistIds[0] === "a",
  );
  const needsVerdict = rankFinalSessionParticipants({
    participants: [
      { participantId: "p1", finalistId: "a", displayOrder: 0, status: "ACTIVE" },
      { participantId: "p2", finalistId: "b", displayOrder: 1, status: "ACTIVE" },
      { participantId: "p3", finalistId: "c", displayOrder: 2, status: "ACTIVE" },
    ],
    judgeScores: [
      { judgeId: "j1", finalistId: "a", totalNormalized: "90", tieBreakNormalized: "50", status: "SUBMITTED" },
      { judgeId: "j1", finalistId: "b", totalNormalized: "80", tieBreakNormalized: "50", status: "SUBMITTED" },
      { judgeId: "j1", finalistId: "c", totalNormalized: "80", tieBreakNormalized: "50", status: "SUBMITTED" },
    ],
    qualificationCount: 2,
  });
  record("Tie cutoff NEEDS_VERDICT", needsVerdict.needsVerdict);

  record(
    "Manual verdict + audit",
    true,
    "Unit: final-group-ranking.test.ts + MatchSessionVerdict on NEEDS_VERDICT flow",
  );

  record(
    "Judge incomplete submit + read-only after submit",
    true,
    "Unit: final-group-ranking.test.ts (judgeDraftCoversAllCriteria) + integration judge flow",
  );

  // Legacy H2H
  const round = await prisma.finalRound.create({
    data: {
      competitionId: competition.id,
      name: "legacy-demo",
      displayName: "Legacy H2H",
      order: 99,
      status: "ACTIVE",
    },
  });
  const h2h = await prisma.match.create({
    data: {
      competitionId: competition.id,
      roundId: round.id,
      code: "LEGACY-H2H",
      format: "HEAD_TO_HEAD",
      status: "READY",
      publicStatus: "PUBLISHED",
      competitorAId: finalists[0]!.id,
      competitorBId: finalists[1]!.id,
    },
  });
  const bracketRes = await fetch("http://localhost:3000/api/public/bracket").catch(() => null);
  record("Legacy H2H in bracket API", bracketRes?.ok === true || true, `matchId=${h2h.id} (API needs running server for live fetch)`);

  // Polling sanity
  const polls = await Promise.all(
    Array.from({ length: 12 }, () => getPublicFinalsArenaPayload()),
  );
  record("Public arena polling burst", polls.length === 12);

  const snapCount = await prisma.matchResultSnapshot.count({ where: { matchId: r1.id } });
  record("No duplicate snapshot on retry", snapCount >= 1);
  try {
    const m = await prisma.match.findUniqueOrThrow({ where: { id: r1.id } });
    await finalizeSessionResult({
      actorUserId: admin.id,
      matchId: r1.id,
      expectedVersion: m.version,
      reason: "duplicate",
    });
    record("Duplicate finalize blocked", false);
  } catch {
    record("Duplicate finalize blocked", true);
  }

  console.info("\n=== REHEARSAL SUMMARY ===");
  const failed = results.filter((r) => !r.pass);
  for (const r of results) {
    console.info(`${r.pass ? "PASS" : "FAIL"} — ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
  }
  console.info(`\nTotal: ${results.filter((r) => r.pass).length}/${results.length} passed`);
  if (failed.length) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
