/**
 * LOCAL/REHEARSAL ONLY fixture for Live Duel E2E.
 *
 * Creates an isolated finals rehearsal run (separate rehearsal competition, users and matches), then puts
 * the first two teams into the rehearsal CK-V3 match and pins it as the rehearsal "current" session.
 * Never touches the production competition's matches, timers, scores or publication.
 *
 * Usage: pnpm tsx scripts/live-duel-e2e-fixture.ts > tmp/duel-fixture.json
 * Refuses to run against a DATABASE_URL that does not point at localhost unless DUEL_FIXTURE_ALLOW_REMOTE=1.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth/password";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { createFinalsRehearsalRun } from "@/server/services/finals-rehearsal-service";
import type { Prisma } from "@prisma/client";

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/localhost|127\.0\.0\.1/.test(url) && process.env.DUEL_FIXTURE_ALLOW_REMOTE !== "1") {
    throw new Error("Refusing to run the duel fixture against a non-local database.");
  }

  const password = `Duel-${randomBytes(9).toString("base64url")}`;
  const email = `duel-e2e-admin-${randomBytes(3).toString("hex")}@test.local`;
  const admin = await prisma.user.create({
    data: {
      email,
      emailNormalized: email,
      name: "Duel E2E Admin",
      passwordHash: await hashPassword(password),
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      isTestAccount: true,
      roleAssignments: { create: { role: "SUPER_ADMIN" } },
    },
  });
  const operatorEmail = `duel-e2e-operator-${randomBytes(3).toString("hex")}@test.local`;
  await prisma.user.create({
    data: {
      email: operatorEmail,
      emailNormalized: operatorEmail,
      name: "Duel E2E Operator",
      passwordHash: await hashPassword(password),
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      isTestAccount: true,
      roleAssignments: { create: { role: "TECH_OPERATOR" } },
    },
  });

  const { runId, manifest } = await createFinalsRehearsalRun(admin.id);
  const competitionId = manifest.competitionId;

  const ck3 = await prisma.match.findFirstOrThrow({ where: { competitionId, code: "CK-V3" } });
  const ck1 = await prisma.match.findFirstOrThrow({ where: { competitionId, code: "CK-V1" } });
  const finalists = await prisma.finalist.findMany({ where: { competitionId }, orderBy: { seed: "asc" }, take: 2 });
  await prisma.matchParticipant.createMany({
    data: finalists.map((finalist, displayOrder) => ({
      matchId: ck3.id,
      finalistId: finalist.id,
      displayOrder,
      status: "ACTIVE" as const,
    })),
  });
  // Pre-start state only (CHECK_IN) so candidates may publish; no timer, no scores, no publication.
  await prisma.match.update({ where: { id: ck3.id }, data: { status: "CHECK_IN" } });
  const competition = await prisma.competition.findUniqueOrThrow({ where: { id: competitionId } });
  await prisma.competition.update({
    where: { id: competitionId },
    data: {
      settings: { ...parseCompetitionSettings(competition.settings), currentMatchId: ck3.id } as Prisma.InputJsonValue,
    },
  });

  const registrations = await prisma.registration.findMany({
    where: { id: { in: finalists.map((f) => f.registrationId) } },
    select: { id: true, team: { select: { teamCode: true } } },
  });
  const teamCodes = registrations.map((r) => r.team?.teamCode);
  const members = manifest.credentials.filter((c) => c.role === "PARTICIPANT" && teamCodes.includes(c.teamCode));

  const output = {
    runId,
    competitionId,
    matchId: ck3.id,
    ck1MatchId: ck1.id,
    admin: { email, password },
    operator: { email: operatorEmail, password },
    teamA: members.filter((m) => m.teamCode === teamCodes[0] || m.teamCode === "REH01"),
    teamB: members.filter((m) => m.teamCode === "REH02"),
    others: manifest.credentials.filter((c) => c.role === "PARTICIPANT" && !teamCodes.includes(c.teamCode)).slice(0, 2),
  };
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
