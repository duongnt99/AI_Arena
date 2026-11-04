import { prisma } from "@/lib/db/prisma";
import {
  buildRegistrationRosterDryRunReport,
  mapRegistrationToRosterDryRunRow,
} from "@/server/domain/registration-roster-report";
import { countAcceptedTeamMembers } from "@/server/domain/team-rules";

export async function getAdminRegistrationRosterSummary() {
  const registrations = await prisma.registration.findMany({
    where: { deletedAt: null, type: "TEAM" },
    select: {
      id: true,
      code: true,
      status: true,
      type: true,
      team: {
        select: {
          members: { select: { status: true } },
          invitations: { select: { status: true, expiresAt: true } },
        },
      },
    },
  });

  const rows = registrations.map(mapRegistrationToRosterDryRunRow);
  const report = buildRegistrationRosterDryRunReport(rows);

  const submittedishStatuses = new Set([
    "SUBMITTED",
    "NEEDS_UPDATE",
    "UNDER_REVIEW",
    "INELIGIBLE",
    "ELIGIBLE",
    "SELECTED",
    "NOT_SELECTED",
    "LOCKED",
  ]);

  const soloSubmittedish = rows.filter(
    (row) => row.acceptedMemberCount === 1 && submittedishStatuses.has(row.status),
  ).length;

  return {
    ...report,
    soloSubmittedishCount: soloSubmittedish,
    teamsNeedingMembers: report.teamMemberCounts.one,
  };
}

export async function loadRegistrationRosterDryRunReport() {
  const registrations = await prisma.registration.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      code: true,
      status: true,
      type: true,
      team: {
        select: {
          members: { select: { status: true } },
          invitations: { select: { status: true, expiresAt: true } },
        },
      },
    },
  });
  return buildRegistrationRosterDryRunReport(registrations.map(mapRegistrationToRosterDryRunRow));
}

export function matchesMemberCountFilter(
  acceptedMemberCount: number,
  type: string,
  filter: string | undefined,
): boolean {
  if (!filter || filter === "all") return true;
  if (type !== "TEAM") return filter === "individual";
  if (filter === "shortage") return acceptedMemberCount === 1;
  const parsed = Number(filter);
  if (parsed === 1 || parsed === 2 || parsed === 3) return acceptedMemberCount === parsed;
  return true;
}

export function countAcceptedMembersForList(
  type: string,
  members: Array<{ status: string }> | undefined,
): number {
  if (type !== "TEAM" || !members) return 0;
  return countAcceptedTeamMembers(members);
}
