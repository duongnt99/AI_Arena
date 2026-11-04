"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { registrationStatusLabel } from "@/lib/status-labels";
import {
  DEFAULT_SOLO_TEAM_NEEDS_UPDATE_MESSAGE,
  DEFAULT_TEAM_PARTICIPATION_BROADCAST_MESSAGE,
  DEFAULT_TEAM_PARTICIPATION_BROADCAST_SUBJECT,
} from "@/config/team-size";
import { DEFAULT_LEGACY_INDIVIDUAL_CONVERSION_MESSAGE } from "@/config/registration-policy";
import {
  bulkConvertIndividualToTeamAction,
  bulkRequestRegistrationUpdateAction,
  bulkRequestSoloTeamMemberUpdateAction,
  broadcastTeamParticipationReminderAction,
  previewParticipantBroadcastAction,
} from "@/server/actions/admin-registration-actions";
import { adminRegistrationsPageRange } from "@/server/domain/admin-registration-pagination";
import type { AdminRegistrationListItem } from "@/server/services/admin-registration-list-service";

function MissingInfoCell({ item }: { item: AdminRegistrationListItem }) {
  const hasProfileGaps = !item.missingInfo.isComplete;
  const hasRosterGap = Boolean(item.rosterShortageSummary) && !item.isLegacyIndividual;
  const hasLegacyIndividual = item.isLegacyIndividual;

  if (!hasProfileGaps && !hasRosterGap && !hasLegacyIndividual) {
    return <span className="text-sm text-emerald-700">Đầy đủ</span>;
  }

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-amber-800">
        {hasLegacyIndividual
          ? "Đăng ký cá nhân cũ"
          : hasProfileGaps
            ? item.missingInfo.compactSummary
            : "Thiếu thành viên đội"}
      </summary>
      <div className="mt-2 space-y-2 text-slate-600">
        {hasLegacyIndividual ? (
          <div>
            <p className="font-medium text-slate-700">Đăng ký cá nhân cũ</p>
            <p>Cần chuyển sang đăng ký đội và bổ sung thành viên.</p>
          </div>
        ) : null}
        {hasRosterGap ? (
          <div>
            <p className="font-medium text-slate-700">Thiếu thành viên</p>
            <p>{item.rosterShortageSummary}</p>
          </div>
        ) : null}
        {hasProfileGaps ? (
          <div>
            <p className="font-medium text-slate-700">Thiếu thông tin</p>
            {item.missingInfo.members.map((member) => (
              <p key={member.userId}>
                {member.name}: {member.missingLabels.join(", ")}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </details>
  );
}

function MemberCountCell({ item }: { item: AdminRegistrationListItem }) {
  if (item.isLegacyIndividual) {
    return <p className="text-xs text-amber-800">Cá nhân — cần chuyển sang đội</p>;
  }
  if (item.type !== "TEAM") {
    return <span className="text-slate-500">—</span>;
  }
  return (
    <div>
      <p className="font-medium">{item.roster.memberCountLabel}</p>
      {item.roster.shortageBadge ? (
        <p className="text-xs text-amber-800">{item.roster.shortageBadge}</p>
      ) : null}
      {item.pendingInvitationCount > 0 ? (
        <p className="text-xs text-slate-500">{item.pendingInvitationCount} lời mời chờ</p>
      ) : null}
    </div>
  );
}

export function RegistrationsTable({
  items,
  total,
  page,
  pageSize,
  q,
  profileFilter,
  memberCountFilter,
  typeFilter,
  rosterSummary,
}: {
  items: AdminRegistrationListItem[];
  total: number;
  page: number;
  pageSize: number;
  q?: string;
  profileFilter?: string;
  memberCountFilter?: string;
  typeFilter?: string;
  rosterSummary: { teamsNeedingMembers: number; soloSubmittedishCount: number };
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [soloMessage, setSoloMessage] = useState(DEFAULT_SOLO_TEAM_NEEDS_UPDATE_MESSAGE);
  const [broadcastSubject, setBroadcastSubject] = useState(DEFAULT_TEAM_PARTICIPATION_BROADCAST_SUBJECT);
  const [broadcastMessage, setBroadcastMessage] = useState(DEFAULT_TEAM_PARTICIPATION_BROADCAST_MESSAGE);
  const [broadcastNotify, setBroadcastNotify] = useState(true);
  const [broadcastEmail, setBroadcastEmail] = useState(true);
  const [broadcastRecipientCount, setBroadcastRecipientCount] = useState<number | null>(null);
  const [broadcastConfirmed, setBroadcastConfirmed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [soloModalOpen, setSoloModalOpen] = useState(false);
  const [legacyModalOpen, setLegacyModalOpen] = useState(false);
  const [legacyMessage, setLegacyMessage] = useState(DEFAULT_LEGACY_INDIVIDUAL_CONVERSION_MESSAGE);
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pageIds = useMemo(() => items.map((item) => item.id), [items]);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const { start, end, totalPages } = adminRegistrationsPageRange({ total, page, pageSize });

  function listQueryString(nextPage: number) {
    const params = new URLSearchParams();
    if (q?.trim()) params.set("q", q.trim());
    if (profileFilter && profileFilter !== "all") params.set("profile", profileFilter);
    if (typeFilter && typeFilter !== "all") params.set("type", typeFilter);
    if (memberCountFilter && memberCountFilter !== "all") params.set("members", memberCountFilter);
    if (nextPage > 1) params.set("page", String(nextPage));
    const query = params.toString();
    return query ? `?${query}` : "";
  }

  function toggleAll() {
    if (allSelected) {
      setSelected((current) => current.filter((id) => !pageIds.includes(id)));
      return;
    }
    setSelected((current) => [...new Set([...current, ...pageIds])]);
  }

  function toggleOne(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function selectIncompleteOnPage() {
    const incompleteIds = items.filter((item) => !item.missingInfo.isComplete).map((item) => item.id);
    setSelected((current) => [...new Set([...current, ...incompleteIds])]);
  }

  function selectSoloOnPage() {
    const soloIds = items
      .filter((item) => item.type === "TEAM" && item.roster.acceptedMemberCount === 1)
      .map((item) => item.id);
    setSelected((current) => [...new Set([...current, ...soloIds])]);
  }

  function selectLegacyIndividualOnPage() {
    const legacyIds = items.filter((item) => item.isLegacyIndividual).map((item) => item.id);
    setSelected((current) => [...new Set([...current, ...legacyIds])]);
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
        <p>
          <span className="font-semibold">Đội thiếu thành viên:</span> {rosterSummary.teamsNeedingMembers}
          <span className="mx-2 text-amber-700">·</span>
          <span className="font-semibold">Đội 1 người đã nộp (cần xử lý):</span>{" "}
          {rosterSummary.soloSubmittedishCount}
        </p>
      </div>

      <form className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="page" value="1" />
        <div>
          <label className="text-sm font-medium text-slate-700" htmlFor="q">Tìm kiếm</label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Mã, email, tên (trưởng nhóm/thành viên), tên đội"
            className="mt-1 h-11 rounded-xl border px-3"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700" htmlFor="profile">Tình trạng hồ sơ cá nhân</label>
          <select id="profile" name="profile" defaultValue={profileFilter ?? "all"} className="mt-1 h-11 rounded-xl border px-3">
            <option value="all">Tất cả</option>
            <option value="complete">Đầy đủ</option>
            <option value="incomplete">Thiếu thông tin</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700" htmlFor="type">Loại đăng ký</label>
          <select
            id="type"
            name="type"
            defaultValue={typeFilter ?? "all"}
            className="mt-1 h-11 rounded-xl border px-3"
          >
            <option value="all">Tất cả</option>
            <option value="TEAM">Đội</option>
            <option value="INDIVIDUAL">Cá nhân cũ</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700" htmlFor="members">Số thành viên</label>
          <select
            id="members"
            name="members"
            defaultValue={memberCountFilter ?? "all"}
            className="mt-1 h-11 rounded-xl border px-3"
          >
            <option value="all">Tất cả</option>
            <option value="shortage">Thiếu thành viên (1 người)</option>
            <option value="1">1 thành viên</option>
            <option value="2">2 thành viên</option>
            <option value="3">3 thành viên</option>
          </select>
        </div>
        <Button type="submit" variant="outline">Lọc</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setBroadcastModalOpen(true);
            setBroadcastConfirmed(false);
            startTransition(async () => {
              const preview = await previewParticipantBroadcastAction();
              if (preview.ok) setBroadcastRecipientCount(preview.data.recipientCount);
            });
          }}
        >
          Gửi nhắc nhở thể thức đội
        </Button>
      </form>

      <p className="text-sm text-slate-500">
        {total === 0
          ? "0 hồ sơ"
          : totalPages > 1
            ? `${total} hồ sơ · Hiển thị ${start}–${end}`
            : `${total} hồ sơ`}
      </p>

      {selected.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <span className="text-sm font-medium text-amber-900">Đã chọn {selected.length} hồ sơ</span>
          <Button type="button" size="sm" onClick={() => setModalOpen(true)}>
            Yêu cầu cập nhật hồ sơ
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setSoloModalOpen(true)}>
            Yêu cầu bổ sung thành viên
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setLegacyModalOpen(true)}>
            Yêu cầu chuyển sang đội
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={selectIncompleteOnPage}>
            Chọn thiếu thông tin trên trang
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={selectSoloOnPage}>
            Chọn đội 1 người trên trang
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={selectLegacyIndividualOnPage}>
            Chọn cá nhân cũ trên trang
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setSelected([])}>
            Bỏ chọn
          </Button>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Chọn tất cả trang" />
              </th>
              <th className="px-4 py-3">Mã</th>
              <th className="px-4 py-3">Thí sinh / đội</th>
              <th className="px-4 py-3">Thành viên</th>
              <th className="px-4 py-3">Trường</th>
              <th className="px-4 py-3">Thiếu thông tin</th>
              <th className="px-4 py-3">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t align-top">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.includes(item.id)}
                    onChange={() => toggleOne(item.id)}
                    aria-label={`Chọn ${item.code}`}
                  />
                </td>
                <td className="px-4 py-3">
                  <Link href={`/admin/registrations/${item.id}`} className="font-medium text-slate-900 underline">
                    {item.code}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium">{item.ownerName}</p>
                  <p className="text-slate-600">{item.ownerEmail}</p>
                  <p className="text-slate-600">
                    {item.isLegacyIndividual ? "Đăng ký cá nhân cũ" : item.teamName ?? "—"}
                  </p>
                  {item.isLegacyIndividual ? (
                    <p className="text-xs text-amber-800">Cá nhân — cần chuyển sang đội</p>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <MemberCountCell item={item} />
                </td>
                <td className="px-4 py-3">
                  <p>{item.institutionLabel}</p>
                  {!item.institutionNormalized ? (
                    <p className="text-xs text-amber-700">Chưa chuẩn hóa</p>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <MissingInfoCell item={item} />
                </td>
                <td className="px-4 py-3">
                  <Badge>{registrationStatusLabel(item.status)}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <nav
          className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"
          aria-label="Phân trang hồ sơ đăng ký"
        >
          {page > 1 ? (
            <Link href={`/admin/registrations${listQueryString(page - 1)}`} className="font-medium underline">
              ← Trước
            </Link>
          ) : (
            <span className="text-slate-400">← Trước</span>
          )}
          <span>
            Trang {Math.min(page, totalPages)} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={`/admin/registrations${listQueryString(page + 1)}`} className="font-medium underline">
              Sau →
            </Link>
          ) : (
            <span className="text-slate-400">Sau →</span>
          )}
        </nav>
      ) : null}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold">Yêu cầu cập nhật hồ sơ</h2>
            <p className="mt-2 text-sm text-slate-600">Đã chọn: {selected.length} hồ sơ đội thi</p>
            <label className="mt-4 block text-sm font-medium" htmlFor="bulk-message">
              Nội dung thông báo *
            </label>
            <textarea
              id="bulk-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ví dụ: Vui lòng kiểm tra và cập nhật thông tin của các thành viên trong đội..."
              className="mt-1 min-h-32 w-full rounded-xl border px-3 py-2"
              required
            />
            {resultText ? <p className="mt-3 text-sm text-slate-700" role="status">{resultText}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={pending}>
                Hủy
              </Button>
              <Button
                type="button"
                disabled={pending || message.trim().length < 3}
                onClick={() => {
                  startTransition(async () => {
                    const result = await bulkRequestRegistrationUpdateAction({
                      registrationIds: selected,
                      message,
                    });
                    if (!result.ok) {
                      setResultText(result.message ?? "Không gửi được yêu cầu.");
                      return;
                    }
                    setResultText(
                      `Đã chọn ${result.data.selected}. Cập nhật ${result.data.updated}. Nhắc lại ${result.data.renotified}. Bỏ qua ${result.data.skipped}. Thông báo ${result.data.notifications}. Email gửi ${result.data.emailsSent}, lỗi ${result.data.emailsFailed}.`,
                    );
                    setSelected([]);
                    setModalOpen(false);
                    router.refresh();
                  });
                }}
              >
                {pending ? "Đang gửi…" : "Gửi yêu cầu"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {soloModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold">Yêu cầu bổ sung thành viên</h2>
            <p className="mt-2 text-sm text-slate-600">Đã chọn: {selected.length} hồ sơ</p>
            <p className="mt-1 text-xs text-slate-500">
              Chỉ áp dụng cho đội có đúng 1 thành viên và trạng thái cho phép chuyển sang Cần bổ sung.
            </p>
            <label className="mt-4 block text-sm font-medium" htmlFor="solo-bulk-message">
              Nội dung thông báo *
            </label>
            <textarea
              id="solo-bulk-message"
              value={soloMessage}
              onChange={(event) => setSoloMessage(event.target.value)}
              className="mt-1 min-h-32 w-full rounded-xl border px-3 py-2"
              required
            />
            {resultText ? <p className="mt-3 text-sm text-slate-700" role="status">{resultText}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSoloModalOpen(false)} disabled={pending}>
                Hủy
              </Button>
              <Button
                type="button"
                disabled={pending || soloMessage.trim().length < 3}
                onClick={() => {
                  startTransition(async () => {
                    const result = await bulkRequestSoloTeamMemberUpdateAction({
                      registrationIds: selected,
                      message: soloMessage,
                    });
                    if (!result.ok) {
                      setResultText(result.message ?? "Không gửi được yêu cầu.");
                      return;
                    }
                    setResultText(
                      `Đã chọn ${result.data.selected}. Đủ điều kiện ${result.data.eligible}. Chuyển NEEDS_UPDATE ${result.data.updatedToNeedsUpdate}. Đã NEEDS_UPDATE ${result.data.alreadyNeedsUpdate}. Bỏ qua ${result.data.skipped}. Thông báo ${result.data.notifications}. Email ${result.data.emailsSent}, lỗi ${result.data.emailsFailed}.`,
                    );
                    setSelected([]);
                    setSoloModalOpen(false);
                    router.refresh();
                  });
                }}
              >
                {pending ? "Đang gửi…" : "Gửi yêu cầu"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {legacyModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold">Yêu cầu chuyển sang đội</h2>
            <p className="mt-2 text-sm text-slate-600">Đã chọn: {selected.length} hồ sơ</p>
            <p className="mt-1 text-xs text-slate-500">
              Chỉ áp dụng cho hồ sơ đăng ký cá nhân cũ (INDIVIDUAL). Hồ sơ sẽ được chuyển sang đội và mở chỉnh sửa khi
              phù hợp.
            </p>
            <label className="mt-4 block text-sm font-medium" htmlFor="legacy-bulk-message">
              Nội dung thông báo *
            </label>
            <textarea
              id="legacy-bulk-message"
              value={legacyMessage}
              onChange={(event) => setLegacyMessage(event.target.value)}
              className="mt-1 min-h-32 w-full rounded-xl border px-3 py-2"
              required
            />
            {resultText ? <p className="mt-3 text-sm text-slate-700" role="status">{resultText}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setLegacyModalOpen(false)} disabled={pending}>
                Hủy
              </Button>
              <Button
                type="button"
                disabled={pending || legacyMessage.trim().length < 3}
                onClick={() => {
                  startTransition(async () => {
                    const result = await bulkConvertIndividualToTeamAction({
                      registrationIds: selected,
                      message: legacyMessage,
                    });
                    if (!result.ok) {
                      setResultText(result.message ?? "Không chuyển được hồ sơ.");
                      return;
                    }
                    setResultText(
                      `Đã chọn ${result.data.selected}. Chuyển thành công ${result.data.converted}. Bỏ qua ${result.data.skipped}. Thông báo ${result.data.notifications}. Email ${result.data.emailsSent}, lỗi ${result.data.emailsFailed}.`,
                    );
                    setSelected([]);
                    setLegacyModalOpen(false);
                    router.refresh();
                  });
                }}
              >
                {pending ? "Đang gửi…" : "Xác nhận chuyển"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {broadcastModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold">Gửi thông báo tới toàn bộ thí sinh</h2>
            <p className="mt-2 text-sm text-slate-600">
              Người nhận: {broadcastRecipientCount ?? "…"} thí sinh (có ghế đăng ký trong cuộc thi, không gồm BTC/reviewer/judge).
            </p>
            <p className="mt-1 text-xs text-slate-500">Thông báo này không thay đổi trạng thái hồ sơ đăng ký.</p>
            <label className="mt-4 block text-sm font-medium" htmlFor="broadcast-subject">Subject</label>
            <input
              id="broadcast-subject"
              value={broadcastSubject}
              onChange={(event) => setBroadcastSubject(event.target.value)}
              className="mt-1 h-11 w-full rounded-xl border px-3"
            />
            <label className="mt-4 block text-sm font-medium" htmlFor="broadcast-message">Nội dung</label>
            <textarea
              id="broadcast-message"
              value={broadcastMessage}
              onChange={(event) => setBroadcastMessage(event.target.value)}
              className="mt-1 min-h-40 w-full rounded-xl border px-3 py-2"
            />
            <div className="mt-3 space-y-2 text-sm">
              <label className="flex gap-2">
                <input type="checkbox" checked={broadcastNotify} onChange={(e) => setBroadcastNotify(e.target.checked)} />
                Thông báo trong hệ thống
              </label>
              <label className="flex gap-2">
                <input type="checkbox" checked={broadcastEmail} onChange={(e) => setBroadcastEmail(e.target.checked)} />
                Email
              </label>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={broadcastConfirmed}
                  onChange={(e) => setBroadcastConfirmed(e.target.checked)}
                />
                Tôi xác nhận gửi thông báo tới danh sách trên
              </label>
            </div>
            {resultText ? <p className="mt-3 text-sm text-slate-700" role="status">{resultText}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setBroadcastModalOpen(false)} disabled={pending}>
                Hủy
              </Button>
              <Button
                type="button"
                disabled={
                  pending ||
                  !broadcastConfirmed ||
                  broadcastSubject.trim().length < 3 ||
                  broadcastMessage.trim().length < 3
                }
                onClick={() => {
                  startTransition(async () => {
                    const result = await broadcastTeamParticipationReminderAction({
                      subject: broadcastSubject,
                      message: broadcastMessage,
                      sendNotification: broadcastNotify,
                      sendEmail: broadcastEmail,
                      confirmed: broadcastConfirmed,
                    });
                    if (!result.ok) {
                      setResultText(result.message ?? "Không gửi được.");
                      return;
                    }
                    setResultText(
                      `Đã gửi tới ${result.data.recipientCount} thí sinh. Thông báo ${result.data.notifications}. Email ${result.data.emailsSent}, lỗi ${result.data.emailsFailed}.`,
                    );
                    setBroadcastModalOpen(false);
                    setBroadcastConfirmed(false);
                  });
                }}
              >
                {pending ? "Đang gửi…" : "Gửi thông báo"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
