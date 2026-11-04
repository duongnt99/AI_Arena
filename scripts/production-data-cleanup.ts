/**
 * ONE-OFF production data cleanup — removes test/transactional data, keeps ADMIN/SUPER_ADMIN.
 *
 * Usage (on server inside app container or with DATABASE_URL):
 *   pnpm exec tsx scripts/production-data-cleanup.ts --dry-run
 *   CONFIRM_PRODUCTION_CLEANUP=yes pnpm exec tsx scripts/production-data-cleanup.ts --execute
 */
import "dotenv/config";
import { PrismaClient, type Role } from "@prisma/client";

const prisma = new PrismaClient();

const KEEP_ROLES: Role[] = ["SUPER_ADMIN", "ADMIN"];
const EXPECTED_DB_NAME = process.env.EXPECTED_DB_NAME ?? "promptoff";

type Counts = Record<string, number>;

async function tableCount(label: string, count: number, counts: Counts) {
  counts[label] = count;
  return count;
}

async function assertProductionGuards() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) throw new Error("DATABASE_URL is required.");
  const dbName = url.split("/").pop()?.split("?")[0] ?? "";
  if (dbName !== EXPECTED_DB_NAME) {
    throw new Error(`Database name mismatch: expected "${EXPECTED_DB_NAME}", got "${dbName}". Aborting.`);
  }
  if (!url.includes("postgres")) {
    throw new Error("DATABASE_URL does not look like PostgreSQL. Aborting.");
  }
}

async function loadKeepUserIds(): Promise<string[]> {
  const rows = await prisma.roleAssignment.findMany({
    where: { role: { in: KEEP_ROLES }, revokedAt: null },
    select: { userId: true },
    distinct: ["userId"],
  });
  return rows.map((row) => row.userId);
}

async function auditCounts(keepUserIds: string[]): Promise<Counts> {
  const counts: Counts = {};
  const notKeep = { notIn: keepUserIds };

  await tableCount("users_total", await prisma.user.count({ where: { deletedAt: null } }), counts);
  await tableCount("users_keep", keepUserIds.length, counts);
  await tableCount("users_delete", await prisma.user.count({ where: { deletedAt: null, id: notKeep } }), counts);
  await tableCount("teams", await prisma.team.count(), counts);
  await tableCount("team_members", await prisma.teamMember.count(), counts);
  await tableCount("team_invitations", await prisma.teamInvitation.count(), counts);
  await tableCount("registrations", await prisma.registration.count(), counts);
  await tableCount("registration_seats", await prisma.registrationSeat.count(), counts);
  await tableCount("submissions", await prisma.submission.count(), counts);
  await tableCount("submission_versions", await prisma.submissionVersion.count(), counts);
  await tableCount("review_assignments", await prisma.reviewAssignment.count(), counts);
  await tableCount("reviews", await prisma.review.count(), counts);
  await tableCount("review_score_items", await prisma.reviewScoreItem.count(), counts);
  await tableCount("finalists", await prisma.finalist.count(), counts);
  await tableCount("matches", await prisma.match.count(), counts);
  await tableCount("timer_sessions", await prisma.timerSession.count(), counts);
  await tableCount("judge_assignments", await prisma.judgeAssignment.count(), counts);
  await tableCount("judge_scores", await prisma.judgeScore.count(), counts);
  await tableCount("judge_score_items", await prisma.judgeScoreItem.count(), counts);
  await tableCount("screen_share_sessions", await prisma.screenShareSession.count(), counts);
  await tableCount("selection_snapshots", await prisma.selectionSnapshot.count(), counts);
  await tableCount("notifications", await prisma.notification.count(), counts);
  await tableCount("login_events", await prisma.loginEvent.count(), counts);
  await tableCount("audit_logs", await prisma.auditLog.count(), counts);
  await tableCount("auth_rate_limits", await prisma.authRateLimit.count(), counts);
  await tableCount("email_outbox", await prisma.emailOutbox.count(), counts);
  await tableCount("email_batches", await prisma.emailBatch.count(), counts);
  await tableCount("competitions", await prisma.competition.count(), counts);
  await tableCount("rubrics", await prisma.rubric.count(), counts);
  await tableCount("rubric_criteria", await prisma.rubricCriterion.count(), counts);
  await tableCount("final_rounds", await prisma.finalRound.count(), counts);
  await tableCount("match_challenges", await prisma.matchChallenge.count(), counts);
  await tableCount("announcements", await prisma.announcement.count(), counts);
  await tableCount("faqs", await prisma.fAQ.count(), counts);
  await tableCount("timeline_items", await prisma.timelineItem.count(), counts);
  await tableCount("static_pages", await prisma.staticPage.count(), counts);
  await tableCount("partner_assets", await prisma.partnerAsset.count(), counts);
  await tableCount("participant_profiles", await prisma.participantProfile.count(), counts);
  await tableCount("consent_records", await prisma.consentRecord.count(), counts);
  await tableCount("verification_tokens", await prisma.verificationToken.count(), counts);
  await tableCount("password_reset_tokens", await prisma.passwordResetToken.count(), counts);
  await tableCount("idempotency_keys", await prisma.idempotencyKey.count(), counts);
  await tableCount("staff_invitations", await prisma.staffInvitation.count(), counts);
  await tableCount("incidents", await prisma.incident.count(), counts);
  await tableCount("file_assets", await prisma.fileAsset.count(), counts);
  await tableCount("on_stage_twists", await prisma.onStageTwist.count(), counts);
  await tableCount("internal_notes", await prisma.internalNote.count(), counts);
  await tableCount("entity_tags", await prisma.entityTag.count(), counts);
  await tableCount("registration_status_history", await prisma.registrationStatusHistory.count(), counts);
  await tableCount("deadline_overrides", await prisma.deadlineOverride.count(), counts);

  return counts;
}

function printCounts(title: string, counts: Counts) {
  console.log(`\n=== ${title} ===`);
  for (const [key, value] of Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))) {
    console.log(`${key}: ${value}`);
  }
}

async function deleteTransactionalData(keepUserIds: string[]) {
  await prisma.$transaction(async (tx) => {
    // Review chain
    await tx.reviewScoreItem.deleteMany();
    await tx.review.deleteMany();
    await tx.reviewAssignment.deleteMany();

    // Judge / final scoring
    await tx.judgeScoreItem.deleteMany();
    await tx.judgeScore.deleteMany();
    await tx.judgeAssignment.deleteMany();

    // Match runtime
    await tx.timerSession.deleteMany();
    await tx.screenShareSession.deleteMany();
    await tx.internalNote.deleteMany();
    await tx.selectionSnapshot.deleteMany();

    // Break match graph before delete
    await tx.match.updateMany({ data: { nextMatchId: null, competitorAId: null, competitorBId: null, winnerId: null } });
    await tx.match.deleteMany();

    // Finalists (after matches cleared)
    await tx.finalist.deleteMany();

    // Submissions
    await tx.submission.updateMany({ data: { currentVersionId: null } });
    await tx.submissionVersion.deleteMany();
    await tx.deadlineOverride.deleteMany();
    await tx.submission.deleteMany();

    // Registrations
    await tx.entityTag.deleteMany();
    await tx.registrationStatusHistory.deleteMany();
    await tx.registrationSeat.deleteMany();
    await tx.registration.deleteMany();

    // Teams
    await tx.teamInvitation.deleteMany();
    await tx.teamMember.deleteMany();
    await tx.team.deleteMany();

    // Twists tied to deleted matches already gone; remove any remaining
    await tx.onStageTwist.deleteMany();

    // Reset final round runtime status
    await tx.finalRound.updateMany({
      data: { status: "DRAFT" },
    });

    // Remove obvious test rubric (name = test100, inactive)
    const testRubrics = await tx.rubric.findMany({ where: { name: "test100" }, select: { id: true } });
    if (testRubrics.length) {
      const ids = testRubrics.map((r) => r.id);
      await tx.rubricCriterion.deleteMany({ where: { rubricId: { in: ids } } });
      await tx.rubric.deleteMany({ where: { id: { in: ids } } });
    }

    // Communications / transient
    await tx.notification.deleteMany();
    await tx.emailOutbox.deleteMany();
    await tx.emailBatch.deleteMany();
    await tx.authRateLimit.deleteMany();

    // Auth tokens for users being removed
    const deleteUserIds = (
      await tx.user.findMany({
        where: { deletedAt: null, id: { notIn: keepUserIds } },
        select: { id: true },
      })
    ).map((u) => u.id);

    if (deleteUserIds.length) {
      await tx.verificationToken.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.passwordResetToken.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.idempotencyKey.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.consentRecord.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.loginEvent.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.participantProfile.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.roleAssignment.deleteMany({ where: { userId: { in: deleteUserIds } } });
      await tx.staffInvitation.deleteMany({
        where: { OR: [{ invitedById: { in: deleteUserIds } }, { userId: { in: deleteUserIds } }] },
      });
      await tx.incident.deleteMany({ where: { reporterId: { in: deleteUserIds } } });
      await tx.fileAsset.deleteMany({ where: { ownerUserId: { in: deleteUserIds } } });
      await tx.auditLog.updateMany({
        where: { actorUserId: { in: deleteUserIds } },
        data: { actorUserId: null },
      });
      await tx.user.deleteMany({ where: { id: { in: deleteUserIds } } });
    }

    // Clean login events without user (loadtest emails)
    await tx.loginEvent.deleteMany({ where: { userId: null } });

    // Remove non-admin audit noise; keep admin actor logs
    await tx.auditLog.deleteMany({
      where: {
        OR: [
          { actorUserId: { notIn: keepUserIds } },
          { actorUserId: null },
        ],
      },
    });

    // Admin-owned participant artifacts (e.g. test registration)
    await tx.participantProfile.deleteMany({
      where: { userId: { in: keepUserIds } },
    });

    // Revoke non-admin roles from keep users if any
    await tx.roleAssignment.deleteMany({
      where: {
        userId: { in: keepUserIds },
        role: { notIn: KEEP_ROLES },
      },
    });
  }, { timeout: 600_000 });
}

async function verifyIntegrity(keepUserIds: string[]) {
  const issues: string[] = [];
  const notKeep = { notIn: keepUserIds };

  const extraUsers = await prisma.user.count({ where: { deletedAt: null, id: notKeep } });
  if (extraUsers > 0) issues.push(`non-admin users remaining: ${extraUsers}`);

  const checks: [string, number][] = [
    ["teams", await prisma.team.count()],
    ["registrations", await prisma.registration.count()],
    ["submissions", await prisma.submission.count()],
    ["review_assignments", await prisma.reviewAssignment.count()],
    ["reviews", await prisma.review.count()],
    ["finalists", await prisma.finalist.count()],
    ["matches", await prisma.match.count()],
    ["timer_sessions", await prisma.timerSession.count()],
    ["judge_assignments", await prisma.judgeAssignment.count()],
    ["judge_scores", await prisma.judgeScore.count()],
    ["notifications", await prisma.notification.count()],
    ["screen_share_sessions", await prisma.screenShareSession.count()],
  ];

  for (const [name, count] of checks) {
    if (count > 0) issues.push(`${name} still has ${count} rows`);
  }

  const competitions = await prisma.competition.count();
  if (competitions === 0) issues.push("competition missing");

  const activeRubrics = await prisma.rubric.count({ where: { isActive: true } });
  if (activeRubrics === 0) issues.push("no active rubrics");

  const admins = await prisma.roleAssignment.count({
    where: { role: { in: KEEP_ROLES }, revokedAt: null },
  });
  if (admins < 2) issues.push(`expected >=2 admin role assignments, got ${admins}`);

  return issues;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const execute = process.argv.includes("--execute");
  if (!dryRun && !execute) {
    console.error("Usage: --dry-run | --execute (with CONFIRM_PRODUCTION_CLEANUP=yes)");
    process.exit(1);
  }

  await assertProductionGuards();
  const keepUserIds = await loadKeepUserIds();

  if (keepUserIds.length === 0) {
    throw new Error("No ADMIN/SUPER_ADMIN users found. Aborting.");
  }
  const superCount = await prisma.roleAssignment.count({
    where: { role: "SUPER_ADMIN", revokedAt: null, userId: { in: keepUserIds } },
  });
  const adminCount = await prisma.roleAssignment.count({
    where: { role: "ADMIN", revokedAt: null, userId: { in: keepUserIds } },
  });
  if (superCount === 0 || adminCount === 0) {
    throw new Error(`Need at least 1 SUPER_ADMIN and 1 ADMIN. Got super=${superCount}, admin=${adminCount}`);
  }

  const keepUsers = await prisma.user.findMany({
    where: { id: { in: keepUserIds } },
    select: { id: true, email: true, status: true },
  });

  console.log("KEEP_USER_IDS:");
  for (const user of keepUsers) {
    const roles = await prisma.roleAssignment.findMany({
      where: { userId: user.id, revokedAt: null },
      select: { role: true },
    });
    console.log(`  ${user.id} | ${user.email} | ${user.status} | ${roles.map((r) => r.role).join(",")}`);
  }

  const before = await auditCounts(keepUserIds);
  printCounts("PRE-CLEANUP COUNTS", before);

  console.log("\nCLASSIFICATION:");
  console.log("PRESERVE: Competition, Rubrics (except test100), RubricCriterion, FinalRound shells, MatchChallenge, CMS (Announcement/FAQ/Timeline/StaticPage), PartnerAsset, ADMIN/SUPER_ADMIN users + role assignments");
  console.log("DELETE: All transactional participant/review/judge/match runtime data, non-admin users, test login/audit noise, notifications, email outbox, auth rate limits");
  console.log("PARTIAL: FinalRound status reset to DRAFT; AuditLog keeps only admin-actor entries");

  if (dryRun) {
    console.log("\nDRY-RUN complete. No changes made.");
    return;
  }

  if (process.env.CONFIRM_PRODUCTION_CLEANUP !== "yes") {
    throw new Error('Set CONFIRM_PRODUCTION_CLEANUP=yes to execute.');
  }

  console.log("\nExecuting cleanup...");
  await deleteTransactionalData(keepUserIds);

  const after = await auditCounts(keepUserIds);
  printCounts("POST-CLEANUP COUNTS", after);

  const issues = await verifyIntegrity(keepUserIds);
  if (issues.length) {
    console.error("\nINTEGRITY ISSUES:");
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exit(2);
  }
  console.log("\nCleanup completed successfully.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
