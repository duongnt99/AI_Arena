import { countAcceptedTeamMembers } from "@/server/domain/team-rules";

export type RegistrationRosterDryRunRow = {
  id: string;
  code: string;
  status: string;
  type: string;
  acceptedMemberCount: number;
  pendingInvitationCount: number;
};

export type RegistrationRosterDryRunReport = {
  totalRegistrations: number;
  byStatus: Record<string, number>;
  teamMemberCounts: {
    one: number;
    two: number;
    three: number;
    overThree: number;
  };
  soloByStatus: Record<string, number>;
  soloWithPendingInvites: number;
  draftSoloTeams: number;
};

export function buildRegistrationRosterDryRunReport(
  rows: RegistrationRosterDryRunRow[],
): RegistrationRosterDryRunReport {
  const byStatus: Record<string, number> = {};
  const soloByStatus: Record<string, number> = {};
  const teamMemberCounts = { one: 0, two: 0, three: 0, overThree: 0 };
  let soloWithPendingInvites = 0;
  let draftSoloTeams = 0;

  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    if (row.type !== "TEAM") continue;

    const count = row.acceptedMemberCount;
    if (count === 1) teamMemberCounts.one += 1;
    else if (count === 2) teamMemberCounts.two += 1;
    else if (count === 3) teamMemberCounts.three += 1;
    else if (count > 3) teamMemberCounts.overThree += 1;

    if (count === 1) {
      soloByStatus[row.status] = (soloByStatus[row.status] ?? 0) + 1;
      if (row.pendingInvitationCount > 0) soloWithPendingInvites += 1;
      if (row.status === "DRAFT") draftSoloTeams += 1;
    }
  }

  return {
    totalRegistrations: rows.length,
    byStatus,
    teamMemberCounts,
    soloByStatus,
    soloWithPendingInvites,
    draftSoloTeams,
  };
}

export function mapRegistrationToRosterDryRunRow(item: {
  id: string;
  code: string;
  status: string;
  type: string;
  team: {
    members: Array<{ status: string }>;
    invitations?: Array<{ status: string; expiresAt: Date }>;
  } | null;
}): RegistrationRosterDryRunRow {
  const acceptedMemberCount =
    item.type === "TEAM" && item.team ? countAcceptedTeamMembers(item.team.members) : 0;
  const now = Date.now();
  const pendingInvitationCount =
    item.team?.invitations?.filter(
      (invite) => invite.status === "PENDING" && invite.expiresAt.getTime() > now,
    ).length ?? 0;

  return {
    id: item.id,
    code: item.code,
    status: item.status,
    type: item.type,
    acceptedMemberCount,
    pendingInvitationCount,
  };
}
