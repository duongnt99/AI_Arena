"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createRegistrationAction,
  inviteMemberAction,
  submitRegistrationAction,
  updateTeamNameAction,
} from "@/server/actions/participant-actions";
import { teamNameDisplayValue } from "@/lib/team-display";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { registrationStatusLabel } from "@/lib/status-labels";
import {
  canEditTeamRoster,
  teamSizeCountLabel,
  teamSizeRequirementLabel,
} from "@/lib/team-registration";
import { formatDateTime } from "@/lib/dates";
import { LEGACY_INDIVIDUAL_REGISTRATION_BLOCKED_MESSAGE, teamOnlyRegistrationModeHint } from "@/config/registration-policy";

type TeamMember = {
  email: string;
  status: string;
  roleLabel: string | null;
};

export function RegistrationWizard({
  hasRegistration,
  status,
  mode,
  teamName,
  registrationCode,
  registrationType,
  submittedAt,
  teamMembers = [],
  teamMinSize,
  teamMaxSize,
  pendingInvitationCount = 0,
  allowEditAfterSubmit,
  isTeamLeader = false,
  statusDisplay,
}: {
  hasRegistration: boolean;
  status?: string;
  statusDisplay?: string;
  mode: string;
  teamName?: string;
  isTeamLeader?: boolean;
  registrationCode?: string;
  registrationType?: "INDIVIDUAL" | "TEAM";
  submittedAt?: string | Date | null;
  teamMembers?: TeamMember[];
  teamMinSize: number;
  teamMaxSize: number;
  pendingInvitationCount?: number;
  allowEditAfterSubmit: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [submitIdempotencyKey] = useState(() => crypto.randomUUID());
  const createGuardRef = useRef(false);

  const statusLabelText = statusDisplay ?? registrationStatusLabel(status ?? "DRAFT");

  const rosterEditable =
    status
      ? canEditTeamRoster({ status, allowEditAfterSubmit }).ok
      : true;
  const acceptedCount = teamMembers.filter((member) => member.status === "ACCEPTED").length;
  const atTeamMax = registrationType === "TEAM" && acceptedCount >= teamMaxSize;
  const teamSizeSettings = { minSize: teamMinSize, maxSize: teamMaxSize };
  const canSubmitTeamSize =
    registrationType !== "TEAM" || (acceptedCount >= teamMinSize && acceptedCount <= teamMaxSize);

  const refreshAfterSuccess = () => {
    router.refresh();
  };

  if (mode === "UNDECIDED") {
    return <p>Hình thức đăng ký chưa được Ban Tổ chức chốt. Bạn chưa thể nộp hồ sơ.</p>;
  }

  if (!hasRegistration) {
    return (
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (createGuardRef.current || pending) return;
          createGuardRef.current = true;
          const formData = new FormData(event.currentTarget);
          formData.set("type", "TEAM");
          startTransition(async () => {
            try {
              const result = await createRegistrationAction(formData);
              if (!result.ok) {
                setMessage(result.message ?? "Không tạo được hồ sơ.");
                return;
              }
              setMessage(null);
              refreshAfterSuccess();
            } finally {
              createGuardRef.current = false;
            }
          });
        }}
      >
        <p className="text-sm text-slate-600">{teamOnlyRegistrationModeHint()}</p>
        <input type="hidden" name="type" value="TEAM" />
        <div>
          <Label htmlFor="teamName">Tên đội *</Label>
          <Input id="teamName" name="teamName" maxLength={120} className="mt-1" required />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Đang tạo…" : "Tạo hồ sơ"}
        </Button>
        {message ? <p className="text-sm text-red-700" role="status">{message}</p> : null}
      </form>
    );
  }

  const submitted = status === "SUBMITTED" || (!rosterEditable && status !== "DRAFT" && status !== "NEEDS_UPDATE");

  if (registrationType === "INDIVIDUAL") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-semibold">Đăng ký cá nhân (hồ sơ cũ)</p>
        <p className="mt-2">{LEGACY_INDIVIDUAL_REGISTRATION_BLOCKED_MESSAGE}</p>
        <p className="mt-2 text-slate-700">
          Mã hồ sơ: <span className="font-medium">{registrationCode}</span> · Trạng thái:{" "}
          {statusLabelText}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm text-slate-600">
          Trạng thái hồ sơ: <span className="font-semibold text-slate-900">{statusLabelText}</span>
        </p>
        {registrationCode ? (
          <p className="mt-1 text-sm text-slate-600">Mã hồ sơ: <span className="font-medium">{registrationCode}</span></p>
        ) : null}
        {submittedAt ? (
          <p className="mt-1 text-sm text-slate-600">Thời điểm nộp: {formatDateTime(submittedAt)}</p>
        ) : null}
        {status === "NEEDS_UPDATE" ? (
          <p className="mt-2 text-sm text-amber-800">
            {registrationType === "TEAM" && acceptedCount < teamMinSize
              ? "Ban Tổ chức yêu cầu bạn bổ sung thành viên để hoàn thiện đội thi. Vui lòng kiểm tra thông báo, mời thành viên và nộp lại hồ sơ đội."
              : "Ban Tổ chức yêu cầu cập nhật hồ sơ đăng ký. Vui lòng kiểm tra thông báo, chỉnh sửa và nộp lại."}
          </p>
        ) : null}
        {submitted ? (
          <p className="mt-2 text-sm text-emerald-800">
            Hồ sơ đã được nộp và hiện đang khóa chỉnh sửa. Bạn có thể xem biên nhận tại{" "}
            <Link href="/dashboard/bien-nhan" className="underline">Biên nhận</Link>.
          </p>
        ) : null}
      </div>

      {registrationType === "TEAM" && teamName ? (
        <section className="space-y-3">
          {rosterEditable && isTeamLeader ? (
            <form
              className="space-y-3 rounded-xl border bg-white p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (pending) return;
                const formData = new FormData(event.currentTarget);
                startTransition(async () => {
                  const result = await updateTeamNameAction(formData);
                  setFeedback(result.message ?? (result.ok ? "Đã lưu tên đội." : "Lỗi"));
                  if (result.ok) refreshAfterSuccess();
                });
              }}
            >
              <Label htmlFor="team-name-edit">Tên đội *</Label>
              <Input
                id="team-name-edit"
                name="teamName"
                maxLength={120}
                required
                defaultValue={teamNameDisplayValue(teamName)}
                className="mt-1"
              />
              <Button type="submit" variant="outline" size="sm" disabled={pending}>
                {pending ? "Đang lưu…" : "Lưu tên đội"}
              </Button>
            </form>
          ) : (
            <div>
              <p className="text-sm text-slate-600">Tên đội</p>
              <p className="text-lg font-semibold text-slate-900">{teamNameDisplayValue(teamName)}</p>
            </div>
          )}
          <p className="text-sm text-slate-600">{teamSizeRequirementLabel(teamSizeSettings)}</p>
          <p className="text-sm font-medium text-slate-800">{teamSizeCountLabel(acceptedCount, teamSizeSettings)}</p>
          {acceptedCount < teamMinSize ? (
            <p className="text-sm text-amber-800">
              Đội của bạn hiện có {String(acceptedCount).padStart(2, "0")} thành viên. Vui lòng bổ sung ít nhất{" "}
              {String(teamMinSize - acceptedCount).padStart(2, "0")} thành viên trước khi nộp hồ sơ.
            </p>
          ) : null}
          {pendingInvitationCount > 0 ? (
            <p className="text-sm text-slate-600">
              {pendingInvitationCount} lời mời đang chờ xác nhận — chưa được tính là thành viên chính thức.
            </p>
          ) : null}
          <ul className="space-y-1 rounded-xl border bg-white p-4 text-sm">
            {teamMembers.map((member) => (
              <li key={`${member.email}-${member.status}`}>
                {member.email}
                {member.roleLabel ? ` · ${member.roleLabel}` : ""}
                {" · "}
                {member.status === "ACCEPTED"
                  ? "Đã tham gia"
                  : member.status === "PENDING"
                    ? "Đang chờ xác nhận"
                    : member.status}
              </li>
            ))}
          </ul>
          {rosterEditable ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (pending || atTeamMax) return;
                const formData = new FormData(event.currentTarget);
                startTransition(async () => {
                  const result = await inviteMemberAction(formData);
                  setFeedback(result.message ?? (result.ok ? "Đã gửi lời mời trong hệ thống." : "Lỗi"));
                  if (result.ok) refreshAfterSuccess();
                });
              }}
            >
              <Label htmlFor="invite-email">Thêm thành viên</Label>
              <p className="text-sm text-slate-600">Cần ít nhất 02 thành viên để nộp hồ sơ.</p>
              <Input
                id="invite-email"
                name="email"
                type="email"
                placeholder="email thành viên"
                required
                disabled={atTeamMax}
                className="mt-1"
              />
              <Button type="submit" variant="outline" disabled={pending || atTeamMax}>
                {pending
                  ? "Đang gửi…"
                  : atTeamMax
                    ? "Đội đã đủ tối đa 03 thành viên"
                    : "Mời trong hệ thống"}
              </Button>
            </form>
          ) : (
            <p className="text-sm text-slate-600">Danh sách thành viên hiện chỉ xem.</p>
          )}
        </section>
      ) : null}

      {rosterEditable ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const formData = new FormData(event.currentTarget);
            startTransition(async () => {
              const result = await submitRegistrationAction(formData);
              if ("ok" in result && result.ok) {
                setMessage(`Đã nộp. Mã hồ sơ: ${result.code}`);
                refreshAfterSuccess();
                return;
              }
              setMessage("message" in result ? result.message ?? "Lỗi" : "Lỗi");
            });
          }}
        >
          <input type="hidden" name="idempotencyKey" value={submitIdempotencyKey} />
          <h2 className="font-semibold">Nộp hồ sơ</h2>
          {registrationType === "TEAM" ? (
            <p className="text-sm text-slate-600">
              Chỉ tính thành viên đã chấp nhận lời mời. Mỗi thành viên phải hoàn tất toàn bộ hồ sơ cá nhân trước khi nộp.
            </p>
          ) : null}
          <label className="flex gap-2 text-sm">
            <input type="checkbox" name="consentToRules" required /> Đồng ý thể lệ
          </label>
          <label className="flex gap-2 text-sm">
            <input type="checkbox" name="consentToDataProcessing" required /> Đồng ý xử lý dữ liệu
          </label>
          <label className="flex gap-2 text-sm">
            <input type="checkbox" name="consentToPublicFinalistProfile" /> Đồng ý công khai hồ sơ finalist không thiết yếu
          </label>
          <Button type="submit" disabled={pending || !canSubmitTeamSize}>
            {pending ? "Đang nộp…" : "Nộp hồ sơ"}
          </Button>
          {registrationType === "TEAM" && !canSubmitTeamSize ? (
            <p className="text-sm text-amber-800" role="status">
              Đội thi cần có tối thiểu 02 thành viên trước khi nộp hồ sơ.
            </p>
          ) : null}
        </form>
      ) : null}

      {feedback ? <p className="text-sm text-emerald-700" role="status">{feedback}</p> : null}
      {message ? (
        <p className={`text-sm ${message.startsWith("Đã nộp") ? "text-emerald-700" : "text-red-700"}`} role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
