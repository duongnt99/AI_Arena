import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  defaultCompetitionSettings,
  parseCompetitionSettings,
  type CompetitionSettings,
} from "@/config/competition-settings";
import { writeAuditLog } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { resolveFinalTieBreakCriterionCode } from "@/server/domain/final-tie-break";
import { loadCanonicalFinalRubricSource } from "@/server/domain/finals-rubric-resolution";
import { ensureGroupRankingSessionTimers, initializeGroupRankingFinals } from "@/server/services/final-session-service";
import { findDuelMatchId } from "@/server/services/live-duel-service";
import { setCurrentMatch, setMatchStatus } from "@/server/services/match-service";
import { hardDeleteOwnedRegistration } from "@/server/services/admin-delete-service";
import {
  requireProductionCompetition,
  updateCompetitionSettings,
} from "@/server/services/competition-service";
import type { FinalsTimerKind } from "@/server/domain/finals-timer-duration";
import {
  buildDurationSyncPreview,
  resetRehearsalTimerKindToStandard,
  syncTimerDurationsToCompetitionSettings,
  type FinalsTimerDurations,
} from "@/server/services/finals-timer-sync";
import type {
  FinalsRehearsalCleanupCounts,
  FinalsRehearsalCredential,
  FinalsRehearsalManifest,
} from "@/types/finals-rehearsal";

const REHEARSAL_NAME = "AI Arena Viet Nam 2026 — REHEARSAL";
const TEAM_COUNT = 8;
const MEMBERS_PER_TEAM = 2;
const JUDGE_COUNT = 3;

function generatePassword(): string {
  return randomBytes(18).toString("base64url");
}

function rehearsalEmail(runId: string, key: string): string {
  return `rehearsal.${runId.slice(0, 8)}.${key}@rehearsal.invalid`.toLowerCase();
}

export function parseRehearsalManifest(raw: unknown): FinalsRehearsalManifest {
  const value = raw as FinalsRehearsalManifest;
  if (!value || value.version !== 1 || !Array.isArray(value.userIds)) {
    throw new Error("Invalid rehearsal manifest");
  }
  return value;
}

async function cloneFinalRubric(
  tx: Prisma.TransactionClient,
  fromCompetitionId: string,
  toCompetitionId: string,
  lockedRubricId: string | null,
): Promise<string> {
  const source = await loadCanonicalFinalRubricSource(fromCompetitionId, lockedRubricId, tx);
  const created = await tx.rubric.create({
    data: {
      competitionId: toCompetitionId,
      stage: "FINAL",
      name: `${source.name} (rehearsal copy)`,
      versionNumber: source.versionNumber,
      isActive: true,
      criteria: {
        create: source.criteria.map((criterion) => ({
          code: criterion.code,
          titleVi: criterion.titleVi,
          titleEn: criterion.titleEn,
          description: criterion.description,
          weight: criterion.weight,
          minScore: criterion.minScore,
          maxScore: criterion.maxScore,
          scoreStep: criterion.scoreStep,
          guidance: criterion.guidance,
          displayOrder: criterion.displayOrder,
          isRequired: criterion.isRequired,
        })),
      },
    },
  });
  return created.id;
}

async function createTestUser(
  tx: Prisma.TransactionClient,
  params: {
    email: string;
    name: string;
    role: "PARTICIPANT" | "JUDGE";
    password: string;
  },
): Promise<string> {
  const passwordHash = await hashPassword(params.password);
  const user = await tx.user.create({
    data: {
      email: params.email,
      emailNormalized: params.email,
      name: params.name,
      passwordHash,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      isTestAccount: true,
      mustChangePassword: params.role === "JUDGE",
      roleAssignments: { create: { role: params.role } },
      profile: {
        create: {
          fullName: params.name,
          institution: "REHEARSAL DEMO",
          customInstitutionName: "REHEARSAL",
        },
      },
    },
  });
  return user.id;
}

export async function getActiveRehearsalRun(runId: string) {
  const run = await prisma.finalsRehearsalRun.findFirst({
    where: { id: runId, status: "ACTIVE" },
    include: { competition: true },
  });
  if (!run || !run.competition.isRehearsal) return null;
  return {
    ...run,
    manifest: parseRehearsalManifest(run.manifest),
    competition: {
      ...run.competition,
      settings: parseCompetitionSettings(run.competition.settings),
    },
  };
}

export async function listActiveRehearsalRuns() {
  return prisma.finalsRehearsalRun.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: { id: true, label: true, createdAt: true, competitionId: true },
  });
}

export async function createFinalsRehearsalRun(actorUserId: string) {
  const production = await requireProductionCompetition();
  const runId = randomUUID();
  const runTag = runId.slice(0, 8);
  const slug = `rehearsal-${runTag}`;
  const settings: CompetitionSettings = {
    ...defaultCompetitionSettings({
      competitionName: REHEARSAL_NAME,
      competitionSlug: slug,
    }),
    sprintDurationSeconds: production.settings.sprintDurationSeconds,
    pitchDurationSeconds: production.settings.pitchDurationSeconds,
    verdictDurationSeconds: production.settings.verdictDurationSeconds,
    publicScoreboardEnabled: false,
    publicScoresEnabled: false,
    venueScreenThumbnailsEnabled: production.settings.venueScreenThumbnailsEnabled ?? false,
    currentMatchId: null,
    livestreamEnabled: false,
    rehearsalCompetitionId: null,
  };

  const manifest: FinalsRehearsalManifest = {
    version: 1,
    competitionId: "",
    userIds: [],
    teamIds: [],
    registrationIds: [],
    finalistIds: [],
    matchIds: [],
    roundIds: [],
    rubricIds: [],
    credentials: [],
  };

  const result = await prisma.$transaction(async (tx) => {
    const competition = await tx.competition.create({
      data: {
        name: REHEARSAL_NAME,
        slug,
        season: production.season,
        isRehearsal: true,
        clonedFromId: production.id,
        publicStatus: "DRAFT",
        maintenanceMode: false,
        settings,
      },
    });
    manifest.competitionId = competition.id;

    const rubricId = await cloneFinalRubric(
      tx,
      production.id,
      competition.id,
      production.settings.finalsLockedRubricId,
    );
    manifest.rubricIds.push(rubricId);

    for (let j = 1; j <= JUDGE_COUNT; j += 1) {
      const password = generatePassword();
      const email = rehearsalEmail(runId, `judge${j}`);
      const judgeId = await createTestUser(tx, {
        email,
        name: `REHEARSAL Judge ${j}`,
        role: "JUDGE",
        password,
      });
      manifest.userIds.push(judgeId);
      manifest.credentials.push({
        label: `Judge ${j}`,
        role: "JUDGE",
        email,
        password,
      });
    }

    for (let t = 1; t <= TEAM_COUNT; t += 1) {
      const code = `REH${String(t).padStart(2, "0")}`;
      const teamName = `REHEARSAL Team ${String(t).padStart(2, "0")}`;
      const memberIds: string[] = [];
      for (let m = 1; m <= MEMBERS_PER_TEAM; m += 1) {
        const password = generatePassword();
        const email = rehearsalEmail(runId, `${code}-m${m}`);
        const userId = await createTestUser(tx, {
          email,
          name: `${teamName} Member ${m}`,
          role: "PARTICIPANT",
          password,
        });
        memberIds.push(userId);
        manifest.userIds.push(userId);
        manifest.credentials.push({
          label: `${teamName} — member ${m}`,
          role: "PARTICIPANT",
          email,
          password,
          teamCode: code,
        });
      }
      const leaderId = memberIds[0]!;
      const team = await tx.team.create({
        data: {
          competitionId: competition.id,
          teamName,
          teamCode: code,
          leaderUserId: leaderId,
          invitationCode: `REH-${runTag}-INV-${code}`,
          status: "ACTIVE",
          members: {
            create: memberIds.map((userId) => ({
              userId,
              status: "ACCEPTED",
              joinedAt: new Date(),
            })),
          },
        },
      });
      manifest.teamIds.push(team.id);

      const registration = await tx.registration.create({
        data: {
          competitionId: competition.id,
          ownerUserId: leaderId,
          teamId: team.id,
          type: "TEAM",
          code: `REH-${runTag}-REG-${code}`,
          status: "SELECTED",
          submittedAt: new Date(),
          seats: { create: memberIds.map((userId) => ({ userId, competitionId: competition.id })) },
        },
      });
      manifest.registrationIds.push(registration.id);

      const finalist = await tx.finalist.create({
        data: {
          competitionId: competition.id,
          registrationId: registration.id,
          seed: t,
          displayName: teamName,
          institutionPublic: "REHEARSAL",
          published: false,
        },
      });
      manifest.finalistIds.push(finalist.id);
    }

    const run = await tx.finalsRehearsalRun.create({
      data: {
        id: runId,
        label: `${REHEARSAL_NAME} (${new Date().toISOString().slice(0, 10)})`,
        competitionId: competition.id,
        manifest,
        createdByUserId: actorUserId,
      },
    });

    return run;
  }, { timeout: 120_000, maxWait: 30_000 });

  const clonedRubricId = manifest.rubricIds[0];
  if (!clonedRubricId) {
    throw new Error("Rehearsal: thiếu rubric FINAL đã clone.");
  }
  await prisma.rubric.updateMany({
    where: {
      competitionId: manifest.competitionId,
      stage: "FINAL",
      id: { not: clonedRubricId },
    },
    data: { isActive: false },
  });
  await prisma.rubric.update({
    where: { id: clonedRubricId },
    data: { isActive: true },
  });

  const clonedRubric = await prisma.rubric.findUniqueOrThrow({
    where: { id: clonedRubricId },
    include: { criteria: true },
  });
  const tieBreakCode = resolveFinalTieBreakCriterionCode(
    clonedRubric.criteria,
    production.settings.finalTieBreakCriterionCode,
  );

  await initializeGroupRankingFinals({
    actorUserId,
    competitionId: manifest.competitionId,
    reason: "Finals rehearsal run bootstrap",
  });

  const rehearsalCompetition = await prisma.competition.findUniqueOrThrow({
    where: { id: manifest.competitionId },
  });
  const rehearsalSettings = parseCompetitionSettings(rehearsalCompetition.settings);
  await prisma.competition.update({
    where: { id: manifest.competitionId },
    data: {
      settings: { ...rehearsalSettings, finalTieBreakCriterionCode: tieBreakCode },
    },
  });

  const matches = await prisma.match.findMany({
    where: { competitionId: manifest.competitionId, format: "GROUP_RANKING" },
    select: { id: true },
  });
  manifest.matchIds = matches.map((m) => m.id);
  const rounds = await prisma.finalRound.findMany({
    where: { competitionId: manifest.competitionId },
    select: { id: true },
  });
  manifest.roundIds = rounds.map((r) => r.id);

  await prisma.finalsRehearsalRun.update({
    where: { id: result.id },
    data: { manifest },
  });

  return { runId: result.id, manifest };
}

export async function countRehearsalEntitiesForCleanup(runId: string): Promise<FinalsRehearsalCleanupCounts> {
  const run = await getActiveRehearsalRun(runId);
  if (!run) throw new Error("Rehearsal run not found");
  const m = run.manifest;
  const matchParticipants = await prisma.matchParticipant.count({
    where: { matchId: { in: m.matchIds } },
  });
  const judgeScores = await prisma.judgeScore.count({ where: { matchId: { in: m.matchIds } } });
  const judgeAssignments = await prisma.judgeAssignment.count({ where: { matchId: { in: m.matchIds } } });
  const screenShareSessions = await prisma.screenShareSession.count({
    where: { contestSessionId: { in: m.matchIds } },
  });
  return {
    users: m.userIds.length,
    teams: m.teamIds.length,
    registrations: m.registrationIds.length,
    finalists: m.finalistIds.length,
    matches: m.matchIds.length,
    matchParticipants,
    judgeScores,
    judgeAssignments,
    screenShareSessions,
    rubrics: m.rubricIds.length,
    rounds: m.roundIds.length,
  };
}

export async function deleteFinalsRehearsalRun(params: {
  runId: string;
  actorUserId: string;
  confirmation: string;
}) {
  if (params.confirmation !== "DELETE REHEARSAL") {
    throw new Error('Nhập chính xác "DELETE REHEARSAL" để xác nhận.');
  }
  const run = await getActiveRehearsalRun(params.runId);
  if (!run) {
    return { alreadyDeleted: true };
  }
  const m = run.manifest;
  const allowedUserIds = new Set(m.userIds);

  async function deleteStrayTeamsLedByRehearsalUsers(tx: Prisma.TransactionClient) {
    const strayTeams = await tx.team.findMany({
      where: {
        leaderUserId: { in: m.userIds },
        id: { notIn: m.teamIds },
      },
      include: { members: true, registration: true },
    });
    for (const team of strayTeams) {
      const linkedUserIds = new Set([team.leaderUserId, ...team.members.map((member) => member.userId)]);
      const onlyRehearsalTestUsers = [...linkedUserIds].every((id) => allowedUserIds.has(id));
      if (!onlyRehearsalTestUsers) {
        throw new Error(
          `Không thể xóa rehearsal: tài khoản test vẫn gắn đội production "${team.teamCode}". Gỡ liên kết thủ công trước.`,
        );
      }
      if (team.registration) {
        await hardDeleteOwnedRegistration(tx, team.registration.id);
        continue;
      }
      await tx.teamInvitation.deleteMany({ where: { teamId: team.id } });
      await tx.teamMember.deleteMany({ where: { teamId: team.id } });
      await tx.team.delete({ where: { id: team.id } });
    }
  }

  await prisma.$transaction(async (tx) => {
    if (m.matchIds.length > 0) {
      await tx.judgeScoreItem.deleteMany({
        where: { judgeScore: { matchId: { in: m.matchIds } } },
      });
      await tx.judgeScore.deleteMany({ where: { matchId: { in: m.matchIds } } });
      await tx.judgeAssignment.deleteMany({ where: { matchId: { in: m.matchIds } } });
      await tx.timerSession.deleteMany({ where: { matchId: { in: m.matchIds } } });
      await tx.matchSessionVerdict.deleteMany({ where: { matchId: { in: m.matchIds } } });
      await tx.matchResultSnapshot.deleteMany({ where: { matchId: { in: m.matchIds } } });
      await tx.screenShareSession.deleteMany({ where: { contestSessionId: { in: m.matchIds } } });
      await tx.screenShareSession.deleteMany({ where: { competitionId: m.competitionId } });
      await tx.matchParticipant.deleteMany({ where: { matchId: { in: m.matchIds } } });
      await tx.match.updateMany({
        where: { id: { in: m.matchIds } },
        data: { nextSessionMatchId: null, nextMatchId: null, presentationParticipantId: null },
      });
      await tx.match.deleteMany({ where: { id: { in: m.matchIds } } });
    }
    if (m.finalistIds.length > 0) {
      await tx.finalist.deleteMany({ where: { id: { in: m.finalistIds } } });
    }
    if (m.registrationIds.length > 0) {
      await tx.registrationSeat.deleteMany({ where: { registrationId: { in: m.registrationIds } } });
      await tx.registration.deleteMany({ where: { id: { in: m.registrationIds } } });
    }
    if (m.teamIds.length > 0) {
      await tx.teamInvitation.deleteMany({ where: { teamId: { in: m.teamIds } } });
      await tx.teamMember.deleteMany({ where: { teamId: { in: m.teamIds } } });
      await tx.team.deleteMany({ where: { id: { in: m.teamIds } } });
    }
    await tx.teamMember.deleteMany({ where: { userId: { in: m.userIds } } });
    await deleteStrayTeamsLedByRehearsalUsers(tx);
    if (m.roundIds.length > 0) {
      await tx.finalRound.deleteMany({ where: { id: { in: m.roundIds } } });
    }
    if (m.rubricIds.length > 0) {
      await tx.rubricCriterion.deleteMany({ where: { rubricId: { in: m.rubricIds } } });
      await tx.rubric.deleteMany({ where: { id: { in: m.rubricIds } } });
    }
    const ownedRegistrations = await tx.registration.findMany({
      where: { ownerUserId: { in: m.userIds } },
      select: { id: true },
    });
    for (const row of ownedRegistrations) {
      await hardDeleteOwnedRegistration(tx, row.id);
    }
    await tx.registrationSeat.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.teamInvitation.deleteMany({ where: { invitedById: { in: m.userIds } } });
    await tx.teamInvitation.updateMany({
      where: { inviteeId: { in: m.userIds } },
      data: { inviteeId: null },
    });
    await tx.screenShareSession.deleteMany({ where: { participantId: { in: m.userIds } } });
    await tx.loginEvent.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.notification.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.consentRecord.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.internalNote.deleteMany({ where: { authorId: { in: m.userIds } } });
    await tx.verificationToken.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.passwordResetToken.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.idempotencyKey.deleteMany({ where: { userId: { in: m.userIds } } });
    await tx.fileAsset.updateMany({
      where: { ownerUserId: { in: m.userIds } },
      data: { ownerUserId: null },
    });
    for (const userId of m.userIds) {
      if (!allowedUserIds.has(userId)) continue;
      await tx.roleAssignment.deleteMany({ where: { userId } });
      await tx.participantProfile.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId, isTestAccount: true } });
    }
    await tx.finalsRehearsalRun.update({
      where: { id: params.runId },
      data: { status: "DELETED", deletedAt: new Date() },
    });
    await tx.competition.delete({ where: { id: m.competitionId, isRehearsal: true } });
  });

  return { alreadyDeleted: false };
}

function rehearsalDurationSettings(settings: CompetitionSettings): FinalsTimerDurations {
  return {
    sprintDurationSeconds: settings.sprintDurationSeconds,
    pitchDurationSeconds: settings.pitchDurationSeconds,
    verdictDurationSeconds: settings.verdictDurationSeconds,
  };
}

export async function getRehearsalDurationSyncPreview(runId: string) {
  const run = await getActiveRehearsalRun(runId);
  if (!run) throw new Error("Không tìm thấy rehearsal run.");
  const production = await requireProductionCompetition();
  const current = rehearsalDurationSettings(run.competition.settings);
  const next = rehearsalDurationSettings(production.settings);
  return {
    rows: buildDurationSyncPreview(current, next),
    competitionId: run.competitionId,
  };
}

export async function syncRehearsalDurationsFromProductionSettings(params: {
  runId: string;
  actorUserId: string;
}) {
  const run = await getActiveRehearsalRun(params.runId);
  if (!run) throw new Error("Không tìm thấy rehearsal run.");
  const production = await requireProductionCompetition();
  const next = rehearsalDurationSettings(production.settings);
  const merged: CompetitionSettings = {
    ...run.competition.settings,
    ...next,
  };
  await updateCompetitionSettings({
    competitionId: run.competitionId,
    actorUserId: params.actorUserId,
    settings: merged,
    reason: "Đồng bộ thời lượng Chung kết từ cài đặt production",
  });
  const sync = await syncTimerDurationsToCompetitionSettings({
    competitionId: run.competitionId,
    settings: next,
  });
  return { sync, settings: next };
}

export async function resetRehearsalRunTimerKind(params: {
  runId: string;
  kind: FinalsTimerKind;
}) {
  const run = await getActiveRehearsalRun(params.runId);
  if (!run) throw new Error("Không tìm thấy rehearsal run.");
  const updated = await resetRehearsalTimerKindToStandard({
    competitionId: run.competitionId,
    kind: params.kind,
  });
  return { updated };
}

export async function assertRehearsalNotInPublicProduction(competitionId: string) {
  const production = await requireProductionCompetition();
  if (production.id === competitionId) {
    throw new Error("Rehearsal competition must not be production");
  }
  const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
  if (!comp?.isRehearsal) throw new Error("Not a rehearsal competition");
}

/**
 * Rehearsal-only shortcut: put two finalists (default seed 1 & 2) on CK-V3, set current match, READY.
 * Does not touch production, scores, or CK-V1/CK-V2 match results.
 */
export async function bootstrapRehearsalDuelTopTwo(params: {
  runId: string;
  actorUserId: string;
  reason: string;
  seeds?: [number, number];
}) {
  const reason = params.reason.trim();
  if (reason.length < 3) throw new Error("Cần ghi lý do (≥ 3 ký tự).");
  const run = await getActiveRehearsalRun(params.runId);
  if (!run) throw new Error("Không tìm thấy rehearsal run.");
  await assertRehearsalNotInPublicProduction(run.competitionId);

  const matchId = await findDuelMatchId(run.competitionId);
  if (!matchId) throw new Error("Rehearsal chưa có phiên CK-V3.");

  const seeds = params.seeds ?? [1, 2];
  const finalists = await prisma.finalist.findMany({
    where: { competitionId: run.competitionId, seed: { in: seeds } },
    orderBy: { seed: "asc" },
  });
  if (finalists.length !== 2) {
    throw new Error(`Cần đúng 2 đội rehearsal theo seed ${seeds.join(" & ")}; hiện có ${finalists.length}.`);
  }

  await prisma.$transaction(async (tx) => {
    await tx.matchParticipant.deleteMany({ where: { matchId } });
    await tx.matchParticipant.createMany({
      data: finalists.map((finalist, displayOrder) => ({
        matchId,
        finalistId: finalist.id,
        displayOrder,
        status: "ACTIVE",
      })),
    });
  });

  await ensureGroupRankingSessionTimers(matchId);
  await setCurrentMatch({ actorUserId: params.actorUserId, matchId, reason });
  await setMatchStatus({
    actorUserId: params.actorUserId,
    matchId,
    status: "READY",
    reason,
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: run.competitionId,
    action: "rehearsal.bootstrap_duel_top_two",
    entityType: "Match",
    entityId: matchId,
    reason,
    after: {
      rehearsalRunId: params.runId,
      finalistIds: finalists.map((f) => f.id),
      seeds,
    },
  });

  return {
    matchId,
    teams: finalists.map((f) => ({ seed: f.seed, displayName: f.displayName })),
  };
}
