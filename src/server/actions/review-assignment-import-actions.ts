"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  applyReviewAssignmentImport,
  previewReviewAssignmentImport,
} from "@/server/services/review-assignment-import-export";

export type ReviewImportActionState =
  | { ok: true; message: string; preview?: Awaited<ReturnType<typeof previewReviewAssignmentImport>> }
  | { ok: false; message: string; preview?: Awaited<ReturnType<typeof previewReviewAssignmentImport>> };

export async function previewReviewAssignmentImportAction(
  _prev: ReviewImportActionState | null,
  formData: FormData,
): Promise<ReviewImportActionState> {
  await requirePermission("review:assign");
  const competition = await getProductionCompetition();
  if (!competition) {
    return { ok: false, message: "Chưa có cuộc thi production." };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Chọn file .xlsx để xem trước." };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const preview = await previewReviewAssignmentImport({
    competitionId: competition.id,
    fileBuffer: buffer,
  });
  if (!preview.ok) {
    const first = preview.issues.slice(0, 5).map((i) => `Dòng ${i.rowNumber}: ${i.message}`).join("\n");
    return {
      ok: false,
      message: preview.issues.length > 5 ? `${first}\n… và ${preview.issues.length - 5} lỗi khác.` : first,
      preview,
    };
  }
  return {
    ok: true,
    message: `Hợp lệ: ${preview.rows.length} bài · tạo ${preview.summary.assignmentCreates} · gỡ ${preview.summary.assignmentRemoves} · giữ nguyên ${preview.summary.unchanged}.`,
    preview,
  };
}

export async function applyReviewAssignmentImportAction(
  _prev: ReviewImportActionState | null,
  formData: FormData,
): Promise<ReviewImportActionState> {
  const user = await requirePermission("review:assign");
  const competition = await getProductionCompetition();
  if (!competition) {
    return { ok: false, message: "Chưa có cuộc thi production." };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Chọn lại file .xlsx để áp dụng." };
  }
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await applyReviewAssignmentImport({
      actorUserId: user.id,
      competitionId: competition.id,
      fileBuffer: buffer,
    });
    revalidatePath("/admin/review-assignments");
    revalidatePath("/reviewer");
    return { ok: true, message: `Đã áp dụng phân công cho ${result.applied} bài.` };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Import thất bại.",
    };
  }
}
