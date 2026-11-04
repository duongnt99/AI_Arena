import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { ProfileForm } from "@/components/forms/profile-form";
import { ChangePasswordForm } from "@/components/forms/change-password-form";
import { formatInstitutionOption } from "@/server/domain/institutions";

export default async function Page() {
  const user = await requireUser();
  const profile = await prisma.participantProfile.findUnique({
    where: { userId: user.id },
    include: { institutionRef: { select: { code: true, name: true } } },
  });
  return (
    <div>
      <h1 className="display text-3xl">Hồ sơ cá nhân</h1>
      <div className="mt-6">
        <ProfileForm
          key={profile?.updatedAt?.toISOString() ?? user.id}
          profile={{
            fullName: profile?.fullName || user.name || "",
            phoneNumber: profile?.phoneNumber,
            institution:
              profile?.institutionRef
                ? formatInstitutionOption(profile.institutionRef.code, profile.institutionRef.name)
                : profile?.institution,
            institutionId: profile?.institutionId,
            customInstitutionName: profile?.customInstitutionName,
            facultyOrDepartment: profile?.facultyOrDepartment,
            major: profile?.major,
            studentId: profile?.studentId,
            academicYear: profile?.academicYear,
            provinceOrCity: profile?.provinceOrCity,
            shortBio: profile?.shortBio,
          }}
        />
      </div>
      <ChangePasswordForm />
    </div>
  );
}
