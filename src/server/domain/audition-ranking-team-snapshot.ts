import { buildRegistrationMembers } from "@/lib/registration-members";
import { registrationStatusLabel, submissionStatusLabel } from "@/lib/status-labels";
import { getProfileInstitutionDisplay, teamLeaderProfile } from "@/server/domain/institution-display";
import { PROFILE_VALUE_MISSING_LABEL } from "@/server/domain/participant-profile";
import { resolveInstitutionLocalityForRanking } from "@/server/domain/institution-locality";
import { registrationInstitution, registrationPublicLabel } from "@/server/services/finalist-service";

export type AuditionRankingTeamMemberSnapshot = {
  name: string;
  email: string;
  institution: string;
  roleLabel: string;
};

export type AuditionRankingTeamSnapshot = {
  teamName: string;
  teamCode: string;
  institution: string;
  /** Locality inferred from canonical school catalog name/code — not participant residence. */
  institutionProvinceOrCity: string;
  /** Participant profile field (leader); may differ from school locality. */
  participantProvinceOrCity: string | null;
  submissionTitle: string | null;
  registrationStatus: string;
  registrationStatusLabel: string;
  submissionStatus: string | null;
  submissionStatusLabel: string | null;
  leaderName: string;
  leaderEmail: string | null;
  leaderPhone: string | null;
  members: AuditionRankingTeamMemberSnapshot[];
  registrationHref: string;
};

type ProfileWithRef = {
  fullName: string;
  phoneNumber: string | null;
  institution: string | null;
  institutionId: string | null;
  customInstitutionName: string | null;
  provinceOrCity: string | null;
  facultyOrDepartment: string | null;
  major: string | null;
  studentId: string | null;
  institutionRef: { code: string; name: string } | null;
};

type RegistrationSnapshotSource = {
  id: string;
  code: string;
  type: "TEAM" | "INDIVIDUAL";
  status: string;
  ownerUserId: string;
  owner: {
    id: string;
    email: string;
    name: string | null;
    profile: ProfileWithRef | null;
  };
  team: {
    leaderUserId: string;
    teamName: string;
    members: Array<{
      userId: string;
      roleLabel: string | null;
      status: string;
      user: {
        id: string;
        email: string;
        name: string | null;
        profile: ProfileWithRef | null;
      };
    }>;
  } | null;
};

type SubmissionSnapshotSource = {
  status: string;
  currentVersion: { submissionTitle: string } | null;
};

function displayOrMissing(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : PROFILE_VALUE_MISSING_LABEL;
}

function memberInstitutionLabel(profile: ProfileWithRef | null): string {
  if (!profile) return PROFILE_VALUE_MISSING_LABEL;
  const { label } = getProfileInstitutionDisplay(profile);
  return label === "—" ? PROFILE_VALUE_MISSING_LABEL : label;
}

export function buildAuditionRankingTeamSnapshot(
  registration: RegistrationSnapshotSource,
  submission: SubmissionSnapshotSource | null,
): AuditionRankingTeamSnapshot {
  const leaderProfile = teamLeaderProfile({
    type: registration.type,
    ownerProfile: registration.owner.profile,
    leaderUserId: registration.team?.leaderUserId,
    members: registration.team?.members.map((member) => ({
      userId: member.userId,
      profile: member.user.profile,
    })),
  });

  const institutionFromLeader = leaderProfile
    ? getProfileInstitutionDisplay(leaderProfile).label
    : getProfileInstitutionDisplay(registration.owner.profile).label;
  const institution =
    institutionFromLeader !== "—"
      ? institutionFromLeader
      : registrationInstitution(registration) ?? PROFILE_VALUE_MISSING_LABEL;

  const leaderUser =
    registration.team?.members.find((member) => member.userId === registration.team?.leaderUserId)?.user ??
    registration.owner;

  const members = buildRegistrationMembers({
    type: registration.type,
    ownerUserId: registration.ownerUserId,
    owner: registration.owner,
    team: registration.team
      ? {
          leaderUserId: registration.team.leaderUserId,
          members: registration.team.members.map((member) => ({
            user: member.user,
            roleLabel: member.roleLabel,
            status: member.status,
          })),
        }
      : null,
  }).map((member) => {
    const sourceMember =
      registration.team?.members.find((entry) => entry.user.id === member.id)?.user.profile ??
      (member.id === registration.owner.id ? registration.owner.profile : null);
    return {
      name: member.name,
      email: member.email,
      institution: memberInstitutionLabel(sourceMember),
      roleLabel: member.roleLabel,
    };
  });

  const title = submission?.currentVersion?.submissionTitle?.trim();
  const locality = resolveInstitutionLocalityForRanking(leaderProfile ?? registration.owner.profile);

  return {
    teamName: registrationPublicLabel(registration),
    teamCode: registration.code,
    institution,
    institutionProvinceOrCity: locality.institutionProvinceOrCity,
    participantProvinceOrCity: locality.participantProvinceOrCity,
    submissionTitle: title ? title : null,
    registrationStatus: registration.status,
    registrationStatusLabel: registrationStatusLabel(registration.status),
    submissionStatus: submission?.status ?? null,
    submissionStatusLabel: submission?.status ? submissionStatusLabel(submission.status) : null,
    leaderName: leaderProfile?.fullName?.trim() || leaderUser.name?.trim() || leaderUser.email,
    leaderEmail: leaderUser.email,
    leaderPhone: leaderProfile?.phoneNumber?.trim() || registration.owner.profile?.phoneNumber?.trim() || null,
    members,
    registrationHref: `/admin/registrations/${registration.id}`,
  };
}

export function formatOptionalTeamField(value: string | null | undefined): string {
  return displayOrMissing(value);
}
