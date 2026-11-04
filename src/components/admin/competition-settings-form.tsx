"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { saveSettingsAction } from "@/server/actions/admin-actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { formatDateTime, toDatetimeLocalInput } from "@/lib/dates";
import type { CompetitionSettings } from "@/config/competition-settings";
import { FinalsDurationField } from "@/components/admin/finals-duration-field";
import { AuditionSubmissionDeadlinePanel } from "@/components/admin/audition-submission-deadline-panel";

type DeadlineAuditRow = {
  id: string;
  action: string;
  reason: string | null;
  createdAt: string;
  actorLabel: string;
  after: Record<string, unknown> | null;
};

export function CompetitionSettingsForm({
  settings,
  deadlineAuditRows = [],
}: {
  settings: CompetitionSettings;
  deadlineAuditRows?: DeadlineAuditRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveSettingsAction(formData);
      if (!result.ok) {
        toast.error(result.message ?? "Không lưu được cài đặt.");
        return;
      }
      toast.success(result.message ?? "Đã lưu cài đặt cuộc thi.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid max-w-3xl gap-4">
      <div>
        <Label htmlFor="competitionName">Tên cuộc thi</Label>
        <Input id="competitionName" name="competitionName" defaultValue={settings.competitionName} className="mt-1" />
      </div>
      <div>
        <Label htmlFor="shortDescription">Mô tả ngắn</Label>
        <Textarea id="shortDescription" name="shortDescription" defaultValue={settings.shortDescription} className="mt-1" />
      </div>
      <div>
        <Label htmlFor="venue">Địa điểm</Label>
        <Input id="venue" name="venue" defaultValue={settings.venue} className="mt-1" />
      </div>
      <div>
        <Label htmlFor="officialContactEmail">Email liên hệ</Label>
        <Input
          id="officialContactEmail"
          name="officialContactEmail"
          defaultValue={settings.officialContactEmail}
          className="mt-1"
        />
      </div>
      <div>
        <Label htmlFor="registrationMode">Hình thức đăng ký</Label>
        <select name="registrationMode" defaultValue={settings.registrationMode} className="mt-1 h-11 w-full rounded-xl border px-3">
          <option value="UNDECIDED">Chưa chốt</option>
          <option value="INDIVIDUAL">Cá nhân</option>
          <option value="TEAM">Đội</option>
          <option value="BOTH">Cả hai</option>
        </select>
      </div>
      <fieldset className="grid gap-4 rounded-2xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">Hạn đăng ký và nộp Audition</legend>
        <p className="text-xs text-slate-500">
          Thời gian theo múi giờ Việt Nam (GMT+7). Để trống nếu chưa chốt hạn. Hạn đăng ký hiển thị trên bảng điều
          khiển thí sinh; hệ thống dùng các mốc này để chặn nộp hồ sơ / nộp bài sau hạn (trừ khi có gia hạn riêng).
        </p>
        <div>
          <Label htmlFor="registrationOpenAt">Mở đăng ký</Label>
          <Input
            id="registrationOpenAt"
            name="registrationOpenAt"
            type="datetime-local"
            defaultValue={toDatetimeLocalInput(settings.registrationOpenAt)}
            className="mt-1 max-w-md"
          />
          {settings.registrationOpenAt ? (
            <p className="mt-1 text-xs text-slate-500">Hiện tại: {formatDateTime(settings.registrationOpenAt)}</p>
          ) : null}
        </div>
        <div>
          <Label htmlFor="registrationCloseAt">Đóng đăng ký</Label>
          <Input
            id="registrationCloseAt"
            name="registrationCloseAt"
            type="datetime-local"
            defaultValue={toDatetimeLocalInput(settings.registrationCloseAt)}
            className="mt-1 max-w-md"
          />
          {settings.registrationCloseAt ? (
            <p className="mt-1 text-xs text-slate-500">Hiện tại: {formatDateTime(settings.registrationCloseAt)}</p>
          ) : null}
        </div>
        <AuditionSubmissionDeadlinePanel settings={settings} auditRows={deadlineAuditRows} />
      </fieldset>
      <div>
        <Label htmlFor="livestreamUrl">Đường dẫn phát trực tiếp</Label>
        <Input id="livestreamUrl" name="livestreamUrl" defaultValue={settings.livestreamUrl} className="mt-1" />
      </div>
      <div>
        <Label htmlFor="submissionEvidenceUrl">Link nộp minh chứng của đội thi</Label>
        <Input
          id="submissionEvidenceUrl"
          name="submissionEvidenceUrl"
          type="url"
          placeholder="https://..."
          defaultValue={settings.submissionEvidenceUrl}
          className="mt-1"
        />
        <p className="mt-1 text-xs text-slate-500">Chỉ http/https. Để trống nếu chưa có link.</p>
      </div>
      <div>
        <Label htmlFor="prizeInformation">Giải thưởng (để trống = Đang cập nhật)</Label>
        <Textarea id="prizeInformation" name="prizeInformation" defaultValue={settings.prizeInformation} className="mt-1" />
      </div>
      <fieldset className="grid gap-4 rounded-2xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">Audition — mặc định toàn cuộc thi</legend>
        <div>
          <Label htmlFor="reviewSubmissionLimit">Số lượt nộp đánh giá mặc định / reviewer</Label>
          <Input
            id="reviewSubmissionLimit"
            name="reviewSubmissionLimit"
            type="number"
            min={1}
            defaultValue={settings.reviewSubmissionLimit}
            className="mt-1 max-w-xs"
          />
          <p className="mt-1 text-xs text-slate-500">
            Mặc định khi bài chưa có cài đặt riêng. Chỉnh từng bài tại Admin → Bài dự thi → chi tiết bài.
          </p>
        </div>
      </fieldset>
      <fieldset className="grid gap-4 rounded-2xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">Chung kết</legend>
        <div>
          <Label htmlFor="finalistCount">Số đội chung kết</Label>
          <Input
            id="finalistCount"
            name="finalistCount"
            type="number"
            min={2}
            defaultValue={settings.finalistCount}
            className="mt-1"
          />
          <p className="mt-1 text-xs text-slate-500">Mặc định 8 đội, loại trực tiếp 8 → 4 → 2.</p>
        </div>
        <label className="flex gap-2 text-sm">
          <input type="checkbox" name="allowByes" defaultChecked={settings.allowByes} />
          Cho phép bye (miễn đấu). Để trống = không bye.
        </label>
      </fieldset>
      <fieldset className="grid gap-4 rounded-2xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">Thời lượng Vòng Chung kết</legend>
        <p className="text-xs text-slate-500">
          Nguồn chuẩn cho GROUP_RANKING production. Nhập phút:giây (ví dụ 45:00, 02:00) hoặc chỉ số phút (ví dụ 45).
          Rehearsal copy khi tạo run; run cũ đồng bộ thủ công tại trang rehearsal.
        </p>
        <FinalsDurationField
          id="sprintDurationInput"
          name="sprintDurationInput"
          label="Phần thi thực hành"
          defaultSeconds={settings.sprintDurationSeconds}
          hint="Mặc định 05:00 (300 giây)."
        />
        <FinalsDurationField
          id="pitchDurationInput"
          name="pitchDurationInput"
          label="Phần thuyết trình"
          defaultSeconds={settings.pitchDurationSeconds}
          hint="Mặc định 01:00 (60 giây)."
        />
        <FinalsDurationField
          id="verdictDurationInput"
          name="verdictDurationInput"
          label="Phần công bố kết quả"
          defaultSeconds={settings.verdictDurationSeconds}
          hint="Mặc định 03:00 (180 giây)."
        />
      </fieldset>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="registrationEnabled" defaultChecked={settings.registrationEnabled} /> Mở đăng ký
      </label>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="submissionEnabled" defaultChecked={settings.submissionEnabled} /> Mở nộp bài
      </label>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="publicScoreboardEnabled" defaultChecked={settings.publicScoreboardEnabled} /> Công khai
        bảng đấu trực tiếp
      </label>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="livestreamEnabled" defaultChecked={settings.livestreamEnabled} /> Bật phát trực tiếp
      </label>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="maintenanceMode" defaultChecked={settings.maintenanceMode} /> Bảo trì
      </label>
      <div>
        <Label htmlFor="reason">Lý do thay đổi (ghi vào nhật ký)</Label>
        <Input id="reason" name="reason" className="mt-1" placeholder="Ví dụ: Điều chỉnh thời lượng phần thi thực hành" />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Đang lưu..." : "Lưu cài đặt"}</Button>
    </form>
  );
}
