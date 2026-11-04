type ProfileLike = {
  fullName: string;
  phoneNumber: string | null;
  institution: string | null;
  facultyOrDepartment: string | null;
  major: string | null;
  studentId: string | null;
} | null;

type UserLike = {
  id: string;
  email: string;
  name: string | null;
  profile: ProfileLike;
};

type TeamMemberLike = {
  user: UserLike;
  roleLabel: string | null;
  status: string;
};

type RegistrationLike = {
  type: string;
  ownerUserId: string;
  owner: UserLike;
  team: {
    leaderUserId: string;
    members: TeamMemberLike[];
  } | null;
};

export type RegistrationMemberView = {
  id: string;
  name: string;
  email: string;
  roleLabel: string;
  memberStatus: string;
  institution: string | null;
  facultyOrDepartment: string | null;
  major: string | null;
  studentId: string | null;
  phoneNumber: string | null;
  isOwner: boolean;
  isLeader: boolean;
};

function displayName(user: UserLike): string {
  return user.profile?.fullName || user.name || user.email;
}

export function buildRegistrationMembers(registration: RegistrationLike): RegistrationMemberView[] {
  const members: RegistrationMemberView[] =
    registration.team?.members.map((member) => ({
      id: member.user.id,
      email: member.user.email,
      name: displayName(member.user),
      roleLabel: member.roleLabel ?? "Thành viên",
      memberStatus: member.status,
      institution: member.user.profile?.institution ?? null,
      facultyOrDepartment: member.user.profile?.facultyOrDepartment ?? null,
      major: member.user.profile?.major ?? null,
      studentId: member.user.profile?.studentId ?? null,
      phoneNumber: member.user.profile?.phoneNumber ?? null,
      isOwner: member.user.id === registration.ownerUserId,
      isLeader: member.user.id === registration.team?.leaderUserId,
    })) ?? [];

  if (!members.some((member) => member.id === registration.owner.id)) {
    members.unshift({
      id: registration.owner.id,
      email: registration.owner.email,
      name: displayName(registration.owner),
      roleLabel: registration.type === "TEAM" ? "Chủ hồ sơ" : "Thí sinh",
      memberStatus: "OWNER",
      institution: registration.owner.profile?.institution ?? null,
      facultyOrDepartment: registration.owner.profile?.facultyOrDepartment ?? null,
      major: registration.owner.profile?.major ?? null,
      studentId: registration.owner.profile?.studentId ?? null,
      phoneNumber: registration.owner.profile?.phoneNumber ?? null,
      isOwner: true,
      isLeader: registration.team?.leaderUserId === registration.owner.id,
    });
  }

  return members;
}
