import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { notFound } from "next/navigation";
import { Badge, Card } from "@/components/ui/form";
import { requirePermission } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates";
import {
  MemberAccountForms,
  RegistrationStatusForm,
  RenameTeamForm,
} from "@/components/admin/registration-support-forms";
import { getProfileInstitutionDisplay, teamLeaderProfile } from "@/server/domain/institution-display";
import { ManualInstitutionForm } from "@/components/admin/manual-institution-form";
import { TeamMemberProfilePanel } from "@/components/admin/team-member-profile-panel";
import { getRegistrationMissingProfileInfo } from "@/server/domain/registration-missing-info";
import { AdminDeleteForm } from "@/components/admin/delete-form";
import {
  deleteRegistrationAction,
  disableUserAction,
  removeTeamMemberAction,
} from "@/server/actions/admin-delete-actions";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("registration:manage");
  const { id } = await params;
  const item = await prisma.registration.findUnique({
    where: { id },
    include: {
      owner: { include: { profile: { include: { institutionRef: true } } } },
      team: {
        include: {
          members: {
            include: { user: { include: { profile: { include: { institutionRef: true } } } } },
          },
        },
      },
      statusHistory: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!item || item.deletedAt) notFound();

  const schoolProfile = teamLeaderProfile({
    type: item.type,
    ownerProfile: item.owner.profile,
    leaderUserId: item.team?.leaderUserId,
    members: item.team?.members.map((member) => ({
      userId: member.user.id,
      profile: member.user.profile,
    })),
  });
  const ownerInstitution = getProfileInstitutionDisplay(schoolProfile);
  const missingInfo = getRegistrationMissingProfileInfo({
    type: item.type,
    ownerUserId: item.ownerUserId,
    owner: {
      id: item.owner.id,
      email: item.owner.email,
      name: item.owner.name,
      profile: item.owner.profile,
    },
    team: item.team
      ? {
          members: item.team.members.map((member) => ({
            status: member.status,
            user: {
              id: member.user.id,
              email: member.user.email,
              name: member.user.name,
              profile: member.user.profile,
            },
          })),
        }
      : null,
  });

  const acceptedTeamProfiles =
    item.type === "TEAM" && item.team
      ? item.team.members
          .filter((member) => member.status === "ACCEPTED")
          .map((member) => ({
            userId: member.user.id,
            email: member.user.email,
            roleLabel: member.user.id === item.team?.leaderUserId ? "Nhóm trưởng" : "Thành viên",
            profile: member.user.profile,
          }))
      : [];

  const members: {
    id: string;
    email: string;
    name: string;
    roleLabel: string;
    memberStatus: string;
    isOwner: boolean;
    isLeader: boolean;
  }[] =
    item.team?.members.map((member) => ({
      id: member.user.id,
      email: member.user.email,
      name: member.user.profile?.fullName || member.user.name || member.user.email,
      roleLabel: member.roleLabel ?? "Thành viên",
      memberStatus: member.status,
      isOwner: member.user.id === item.ownerUserId,
      isLeader: member.user.id === item.team?.leaderUserId,
    })) ?? [];
  if (!members.some((member) => member.id === item.owner.id)) {
    members.unshift({
      id: item.owner.id,
      email: item.owner.email,
      name: item.owner.profile?.fullName || item.owner.name || item.owner.email,
      roleLabel: item.type === "TEAM" ? "Chủ hồ sơ" : "Thí sinh",
      memberStatus: "OWNER",
      isOwner: true,
      isLeader: item.team?.leaderUserId === item.owner.id,
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm">
        <Link href="/admin/registrations" className="text-slate-600 underline">
          ← Danh sách đăng ký
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="display text-3xl">{item.code}</h1>
        <Badge>{item.status}</Badge>
        <Badge tone="blue">{item.type === "TEAM" ? "Đội" : "Cá nhân"}</Badge>
      </div>
      <Card>
        <p>
          {item.owner.profile?.fullName} — {item.owner.email}
        </p>
        <p>
          Trường: {ownerInstitution.label}
          {!ownerInstitution.isNormalized ? " (Chưa chuẩn hóa)" : ""}
        </p>
        <p>Thiếu thông tin: {missingInfo.summary}</p>
        <p>Nộp lúc: {formatDateTime(item.submittedAt)}</p>
        <div className="mt-4 border-t border-slate-200 pt-4">
          <h2 className="font-semibold">Chuẩn hóa / Đổi trường</h2>
          <p className="mt-1 text-sm text-slate-600">
            Chọn trường trong danh mục. Chỉ cập nhật trường chuẩn của nhóm trưởng, giữ nguyên tên trường gốc.
          </p>
          <div className="mt-3">
            <ManualInstitutionForm registrationId={item.id} currentLabel={ownerInstitution.label} />
          </div>
        </div>
        {item.team ? <p>Mã đội: {item.team.teamCode}</p> : null}
      </Card>

      {item.type === "TEAM" && item.team ? (
        <Card>
          <h2 className="font-semibold">Hồ sơ thành viên (đã chấp nhận)</h2>
          <p className="mt-1 text-sm text-slate-600">
            Thông tin cá nhân theo hồ sơ thí sinh — chỉ xem, không thay đổi trạng thái đăng ký.
          </p>
          <div className="mt-4">
            <TeamMemberProfilePanel members={acceptedTeamProfiles} />
          </div>
        </Card>
      ) : null}

      {item.team ? (
        <Card>
          <h2 className="font-semibold">Đổi tên đội</h2>
          <p className="mt-1 text-sm text-slate-600">Dùng khi đội gõ nhầm lúc đăng ký. Có ghi audit.</p>
          <div className="mt-4">
            <RenameTeamForm registrationId={item.id} teamName={item.team.teamName} />
          </div>
        </Card>
      ) : null}

      <Card>
        <h2 className="font-semibold">Tài khoản thành viên</h2>
        <p className="mt-1 text-sm text-slate-600">
          Đặt mật khẩu mới hoặc sửa email khi thí sinh quên / gõ nhầm. Gửi mật khẩu cho họ ngoài hệ thống. Không hiện
          mật khẩu cũ.
        </p>
        <div className="mt-4 space-y-6">
          {members.map((member) => (
            <div key={member.id} className="rounded-xl border border-slate-200 p-4">
              <p className="font-medium">{member.name}</p>
              <p className="text-sm text-slate-600">
                {member.email} · {member.roleLabel}
                {member.memberStatus !== "OWNER" ? ` · ${member.memberStatus}` : null}
              </p>
              <MemberAccountForms registrationId={item.id} userId={member.id} email={member.email} />
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {!member.isOwner && !member.isLeader && member.memberStatus !== "REMOVED" ? (
                  <div className="rounded-xl border border-red-100 p-3">
                    <p className="text-sm font-medium">Gỡ khỏi đội</p>
                    <div className="mt-2">
                      <AdminDeleteForm
                        idPrefix={`remove-${member.id}`}
                        action={removeTeamMemberAction}
                        hidden={{ registrationId: item.id, userId: member.id }}
                        warning="Thành viên mất chỗ trong đội, có thể đăng ký hồ sơ khác."
                        submitLabel="Gỡ khỏi đội"
                      />
                    </div>
                  </div>
                ) : null}
                <div className="rounded-xl border border-red-100 p-3">
                  <p className="text-sm font-medium">Vô hiệu hóa tài khoản</p>
                  <div className="mt-2">
                    <AdminDeleteForm
                      idPrefix={`disable-${member.id}`}
                      action={disableUserAction}
                      hidden={{ registrationId: item.id, userId: member.id }}
                      warning="Không đăng nhập được. Không xóa lịch sử hồ sơ/bài nộp."
                      submitLabel="Vô hiệu hóa tài khoản"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Cập nhật trạng thái hồ sơ</h2>
        <div className="mt-4">
          <RegistrationStatusForm registrationId={item.id} />
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Xóa hồ sơ đăng ký</h2>
        <p className="mt-1 text-sm text-slate-600">
          Hồ sơ chuyển WITHDRAWN, ẩn khỏi danh sách, xóa chỗ ngồi để user đăng ký lại. Không xóa nếu còn gắn trận.
        </p>
        <div className="mt-4">
          <AdminDeleteForm
            idPrefix={`reg-${item.id}`}
            action={deleteRegistrationAction}
            hidden={{ registrationId: item.id }}
            warning="Bài Audition của hồ sơ này cũng bị ẩn."
            submitLabel="Xóa hồ sơ"
          />
        </div>
      </Card>
    </div>
  );
}
