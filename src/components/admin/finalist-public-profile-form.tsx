"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea, Card } from "@/components/ui/form";
import { FinalistMemberPhotoField } from "@/components/admin/finalist-member-photo-field";
import { resizeImagePreserveAspect } from "@/lib/image/resize-preserve-aspect";
import {
  saveFinalistPublicProfileAction,
  uploadFinalistPublicImageAction,
  type FinalistProfileAdminState,
} from "@/server/actions/finalist-public-profile-actions";
import type { AdminFinalistMemberRow } from "@/server/services/finalist-public-profile-service";

const idle: FinalistProfileAdminState = { ok: true, message: "" };

type MemberState = Pick<
  AdminFinalistMemberRow,
  "teamMemberId" | "displayName" | "roleLabel" | "photoAssetId" | "published" | "photoPublished"
>;

export function FinalistPublicProfileForm({
  finalistId,
  slug,
  published,
  initial,
}: {
  finalistId: string;
  slug: string;
  published: boolean;
  initial: {
    projectTitle: string;
    projectDescription: string;
    highlightsMarkdown: string;
    videoUrl: string | null;
    demoUrl: string | null;
    teamImageAssetId: string | null;
    members: MemberState[];
    showProjectTitle: boolean;
    showDescription: boolean;
    showHighlights: boolean;
    showVideo: boolean;
    showDemo: boolean;
    showMembers: boolean;
  };
}) {
  const [saveState, saveAction, savePending] = useActionState(saveFinalistPublicProfileAction, idle);
  const [uploadState, setUploadState] = useState<FinalistProfileAdminState>(idle);
  const [teamUploadPending, setTeamUploadPending] = useState(false);
  const [teamImageAssetId, setTeamImageAssetId] = useState(initial.teamImageAssetId);
  const [members, setMembers] = useState<MemberState[]>(initial.members);
  const fileRef = useRef<HTMLInputElement>(null);

  const teamPreview = teamImageAssetId
    ? `/api/admin/finalist-assets/${teamImageAssetId}?finalistId=${encodeURIComponent(finalistId)}`
    : null;

  function patchMember(teamMemberId: string, patch: Partial<MemberState>) {
    setMembers((prev) =>
      prev.map((row) => (row.teamMemberId === teamMemberId ? { ...row, ...patch } : row)),
    );
  }

  const membersPayload = members.map((m) => ({
    teamMemberId: m.teamMemberId,
    photoAssetId: m.photoAssetId,
    published: m.published,
    photoPublished: m.photoPublished,
  }));

  return (
    <div className="space-y-6">
      <Card>
        <p className="text-sm text-slate-600">
          Slug công khai: <code className="font-mono text-xs">/finalists/{slug}</code>
          {published ? (
            <Link href={`/finalists/${slug}`} target="_blank" className="ml-3 font-medium text-blue-700 underline">
              Xem trước (nếu đã công bố)
            </Link>
          ) : (
            <span className="ml-3 text-amber-700">Đội chưa công bố — trang public trả 404.</span>
          )}
        </p>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Ảnh đại diện đội</h2>
        <div className="flex flex-wrap items-end gap-4">
          <div className="h-28 w-44 overflow-hidden rounded-xl border bg-slate-100">
            {teamPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={teamPreview} alt="" className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">Chưa có ảnh</div>
            )}
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setTeamUploadPending(true);
                try {
                  const prepared = await resizeImagePreserveAspect(file, 2400);
                  const fd = new FormData();
                  fd.set("finalistId", finalistId);
                  fd.set(
                    "file",
                    new File([prepared.blob], prepared.filename, { type: prepared.contentType }),
                  );
                  const result = await uploadFinalistPublicImageAction(idle, fd);
                  setUploadState(result);
                  if (result.ok && result.assetId) setTeamImageAssetId(result.assetId);
                } catch (err) {
                  setUploadState({
                    ok: false,
                    message: err instanceof Error ? err.message : "Upload thất bại.",
                  });
                } finally {
                  setTeamUploadPending(false);
                }
              }}
            />
            <Button type="button" variant="outline" disabled={teamUploadPending} onClick={() => fileRef.current?.click()}>
              {teamUploadPending ? "Đang tải…" : "Upload ảnh"}
            </Button>
            {uploadState.message ? <p className="mt-2 text-sm">{uploadState.message}</p> : null}
          </div>
        </div>
      </Card>

      <form action={saveAction} className="space-y-4">
        <input type="hidden" name="finalistId" value={finalistId} />
        <input type="hidden" name="teamImageAssetId" value={teamImageAssetId ?? ""} />
        <input type="hidden" name="membersJson" value={JSON.stringify(membersPayload)} />

        <Card className="space-y-3">
          <Label htmlFor="projectTitle">Tên dự án / sản phẩm</Label>
          <Input id="projectTitle" name="projectTitle" defaultValue={initial.projectTitle} maxLength={200} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="showProjectTitle" defaultChecked={initial.showProjectTitle} />
            Hiển thị công khai
          </label>
        </Card>

        <Card className="space-y-3">
          <Label htmlFor="projectDescription">Giới thiệu dự án</Label>
          <Textarea id="projectDescription" name="projectDescription" rows={5} defaultValue={initial.projectDescription} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="showDescription" defaultChecked={initial.showDescription} />
            Hiển thị công khai
          </label>
        </Card>

        <Card className="space-y-3">
          <Label htmlFor="highlightsMarkdown">Điểm nổi bật (markdown)</Label>
          <Textarea id="highlightsMarkdown" name="highlightsMarkdown" rows={4} defaultValue={initial.highlightsMarkdown} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="showHighlights" defaultChecked={initial.showHighlights} />
            Hiển thị công khai
          </label>
        </Card>

        <Card className="space-y-3">
          <Label htmlFor="videoUrl">Link video (YouTube / Vimeo / Google Drive)</Label>
          <Input id="videoUrl" name="videoUrl" type="url" defaultValue={initial.videoUrl ?? ""} placeholder="https://..." />
          <p className="text-xs text-slate-600">
            Google Drive: dùng link chia sẻ file video (ví dụ{" "}
            <code className="text-[11px]">drive.google.com/file/d/…/view</code>). Trước khi công bố, đặt quyền
            &quot;Bất kỳ ai có liên kết&quot; — hệ thống không tự đổi quyền file.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="showVideo" defaultChecked={initial.showVideo} />
            Hiển thị embed video
          </label>
        </Card>

        <Card className="space-y-3">
          <Label htmlFor="demoUrl">Link demo (HTTPS)</Label>
          <Input id="demoUrl" name="demoUrl" type="url" defaultValue={initial.demoUrl ?? ""} placeholder="https://..." />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="showDemo" defaultChecked={initial.showDemo} />
            Hiển thị nút Trải nghiệm Demo
          </label>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">Thành viên đội thi</h2>
              <p className="mt-1 text-sm text-slate-600">
                Danh sách lấy từ hồ sơ đăng ký chính thức (TeamMember). Không hiển thị email hay số điện thoại.
                Mặc định ẩn — chỉ bật sau khi có đồng ý công bố.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="showMembers" defaultChecked={initial.showMembers} />
              Hiển thị block thành viên
            </label>
          </div>

          {members.length === 0 ? (
            <p className="text-sm text-slate-600">Chưa có thành viên ACCEPTED trong hồ sơ đội.</p>
          ) : null}

          {members.map((member) => (
            <div key={member.teamMemberId} className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div>
                <p className="font-semibold text-slate-900">{member.displayName}</p>
                <p className="text-sm text-slate-600">{member.roleLabel}</p>
                <p className="mt-1 font-mono text-[10px] text-slate-400">ID: {member.teamMemberId}</p>
              </div>

              <FinalistMemberPhotoField
                finalistId={finalistId}
                teamMemberId={member.teamMemberId}
                photoAssetId={member.photoAssetId}
                onChange={(assetId) => patchMember(member.teamMemberId, { photoAssetId: assetId })}
              />

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={member.published}
                  onChange={(e) => {
                    const publishedMember = e.target.checked;
                    patchMember(member.teamMemberId, {
                      published: publishedMember,
                      photoPublished: publishedMember ? member.photoPublished : false,
                    });
                  }}
                />
                Hiển thị thành viên trên trang công khai
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={member.photoPublished}
                  disabled={!member.published || !member.photoAssetId}
                  onChange={(e) => patchMember(member.teamMemberId, { photoPublished: e.target.checked })}
                />
                Công bố ảnh chân dung (chỉ khi đã upload và được phép hiển thị thành viên)
              </label>
            </div>
          ))}
        </Card>

        <Button type="submit" disabled={savePending}>{savePending ? "Đang lưu…" : "Lưu hồ sơ công khai"}</Button>
        {saveState.message ? (
          <p className={saveState.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
            {saveState.message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
