import {
  buildParticipantProfileDisplayRows,
  PROFILE_VALUE_MISSING_LABEL,
} from "@/server/domain/participant-profile";

type MemberProfile = {
  userId: string;
  email: string;
  roleLabel: string;
  profile: {
    fullName?: string | null;
    phoneNumber?: string | null;
    institution?: string | null;
    institutionId?: string | null;
    customInstitutionName?: string | null;
    facultyOrDepartment?: string | null;
    major?: string | null;
    studentId?: string | null;
    academicYear?: string | null;
    provinceOrCity?: string | null;
    shortBio?: string | null;
    institutionRef?: { code: string; name: string } | null;
  } | null;
};

export function TeamMemberProfilePanel({ members }: { members: MemberProfile[] }) {
  if (members.length === 0) {
    return <p className="text-sm text-slate-600">Chưa có thành viên đã chấp nhận lời mời.</p>;
  }

  return (
    <div className="space-y-4">
      {members.map((member) => {
        const rows = buildParticipantProfileDisplayRows(member.profile, member.profile?.institutionRef).filter(
          (row) => row.label !== "Họ và tên",
        );
        const fullName = member.profile?.fullName?.trim() || PROFILE_VALUE_MISSING_LABEL;
        return (
          <article
            key={member.userId}
            className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 md:p-5"
          >
            <header className="mb-3 border-b border-slate-200 pb-3">
              <p className="font-semibold text-slate-900">{fullName}</p>
              <p className="mt-1 text-sm text-slate-600">
                <span className="font-medium text-slate-700">{member.roleLabel}</span>
                {" · "}
                {member.email}
              </p>
            </header>
            <dl className="grid gap-2 sm:grid-cols-2">
              {rows.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{row.label}</dt>
                  <dd className="mt-0.5 text-sm text-slate-900 break-words">{row.value}</dd>
                </div>
              ))}
            </dl>
          </article>
        );
      })}
    </div>
  );
}
