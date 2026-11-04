/**
 * Create a finals rehearsal run on the server (admin SUPER_ADMIN id required).
 * Usage: pnpm tsx scripts/create-finals-rehearsal-run.ts [actorUserId]
 */
import { prisma } from "@/lib/db/prisma";
import { createFinalsRehearsalRun } from "@/server/services/finals-rehearsal-service";

async function main() {
  const actorUserId =
    process.argv[2] ??
    (
      await prisma.user.findFirst({
        where: { roleAssignments: { some: { role: "SUPER_ADMIN" } } },
        select: { id: true },
      })
    )?.id;

  if (!actorUserId) {
    console.error("No SUPER_ADMIN user found. Pass actor user id as first argument.");
    process.exit(1);
  }

  const { runId, manifest } = await createFinalsRehearsalRun(actorUserId);
  console.log(JSON.stringify({ runId, competitionId: manifest.competitionId, credentials: manifest.credentials }, null, 2));
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
