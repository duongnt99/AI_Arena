/**
 * Read-only registration roster + type report (no mutations).
 * Usage: pnpm exec tsx scripts/report-registration-team-roster.ts
 */
import { prisma } from "../src/lib/db/prisma";
import {
  buildRegistrationRosterDryRunReport,
  mapRegistrationToRosterDryRunRow,
} from "../src/server/domain/registration-roster-report";
import { countAcceptedTeamMembers } from "../src/server/domain/team-rules";

const STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "NEEDS_UPDATE",
  "ELIGIBLE",
  "INELIGIBLE",
  "UNDER_REVIEW",
  "SELECTED",
  "NOT_SELECTED",
  "LOCKED",
  "WITHDRAWN",
] as const;

function countByStatus(rows: Array<{ status: string }>) {
  const out: Record<string, number> = {};
  for (const status of STATUSES) out[status] = 0;
  for (const row of rows) {
    out[row.status] = (out[row.status] ?? 0) + 1;
  }
  return out;
}

async function main() {
  const registrations = await prisma.registration.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      code: true,
      status: true,
      type: true,
      ownerUserId: true,
      teamId: true,
      team: {
        select: {
          id: true,
          leaderUserId: true,
          members: { select: { status: true, userId: true } },
          invitations: { select: { status: true, expiresAt: true } },
        },
      },
      seats: { select: { userId: true } },
      submissions: { select: { id: true } },
    },
  });

  const teamRows = registrations.filter((r) => r.type === "TEAM");
  const individualRows = registrations.filter((r) => r.type === "INDIVIDUAL");

  const rosterReport = buildRegistrationRosterDryRunReport(registrations.map(mapRegistrationToRosterDryRunRow));

  const individualStructure = individualRows.map((row) => ({
    code: row.code,
    status: row.status,
    ownerUserId: row.ownerUserId,
    hasTeam: Boolean(row.teamId && row.team),
    hasTeamMember: (row.team?.members.length ?? 0) > 0,
    acceptedMemberCount: row.team ? countAcceptedTeamMembers(row.team.members) : 0,
    hasRegistrationSeat: row.seats.length > 0,
    seatUserIds: row.seats.map((seat) => seat.userId),
    submissionCount: row.submissions.length,
    leaderMatchesOwner: row.team ? row.team.leaderUserId === row.ownerUserId : false,
  }));

  console.log(
    JSON.stringify(
      {
        totalRegistrations: registrations.length,
        teamCount: teamRows.length,
        individualCount: individualRows.length,
        teamByStatus: countByStatus(teamRows),
        individualByStatus: countByStatus(individualRows),
        roster: rosterReport,
        individualStructureSummary: {
          withTeam: individualStructure.filter((row) => row.hasTeam).length,
          withTeamMember: individualStructure.filter((row) => row.hasTeamMember).length,
          withSeat: individualStructure.filter((row) => row.hasRegistrationSeat).length,
          withSubmissions: individualStructure.filter((row) => row.submissionCount > 0).length,
        },
        individualSamples: individualStructure.slice(0, 20),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
