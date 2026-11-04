import {
  getMissingParticipantProfileFields,
  type ParticipantProfileFields,
} from "@/server/domain/participant-profile";

export type RegistrationMemberMissingInfo = {
  userId: string;
  name: string;
  email: string;
  missingLabels: string[];
};

export type RegistrationMissingProfileInfo = {
  isComplete: boolean;
  incompleteMemberCount: number;
  members: RegistrationMemberMissingInfo[];
  summary: string;
  compactSummary: string;
};

type UserLike = {
  id: string;
  email: string;
  name: string | null;
  profile: ParticipantProfileFields | null;
};

type RegistrationLike = {
  type: string;
  ownerUserId: string;
  owner: UserLike;
  team: {
    members: Array<{
      status: string;
      user: UserLike;
    }>;
  } | null;
};

function displayName(user: UserLike): string {
  return user.profile?.fullName?.trim() || user.name?.trim() || user.email;
}

function memberProfiles(registration: RegistrationLike): UserLike[] {
  const acceptedMembers =
    registration.team?.members
      .filter((member) => member.status === "ACCEPTED")
      .map((member) => member.user) ?? [];

  if (registration.type === "INDIVIDUAL") {
    return [registration.owner];
  }

  const users = [...acceptedMembers];
  if (!users.some((user) => user.id === registration.ownerUserId)) {
    users.unshift(registration.owner);
  }
  return users;
}

export function getRegistrationMissingProfileInfo(
  registration: RegistrationLike,
): RegistrationMissingProfileInfo {
  const members = memberProfiles(registration).map((user) => {
    const missing = getMissingParticipantProfileFields(user.profile);
    return {
      userId: user.id,
      name: displayName(user),
      email: user.email,
      missingLabels: missing.map((field) => field.label),
    };
  });

  const incompleteMembers = members.filter((member) => member.missingLabels.length > 0);
  const isComplete = incompleteMembers.length === 0;

  const compactSummary = isComplete
    ? "Đầy đủ"
    : incompleteMembers.length === 1
      ? `${incompleteMembers[0].name}: ${incompleteMembers[0].missingLabels.join(", ")}`
      : `${incompleteMembers.length} thành viên thiếu thông tin`;

  const summary = isComplete
    ? "Đầy đủ"
    : incompleteMembers
        .map((member) => `${member.name}: ${member.missingLabels.join(", ")}`)
        .join(" · ");

  return {
    isComplete,
    incompleteMemberCount: incompleteMembers.length,
    members: incompleteMembers,
    summary,
    compactSummary,
  };
}
