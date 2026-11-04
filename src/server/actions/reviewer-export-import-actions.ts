"use server";

import { revalidatePath } from "next/cache";
import { requireAnyRole } from "@/lib/auth/guards";
import {
  applyReviewerScoresImport,
  MAX_REVIEWER_IMPORT_BYTES,
  previewReviewerScoresImport,
} from "@/server/services/reviewer-export-import-service";

export type ReviewerScoreImportActionState =
  | {
      ok: true;
      message: string;
      preview?: Awaited<ReturnType<typeof previewReviewerScoresImport>>;
    }
  | {
      ok: false;
      message: string;
      preview?: Awaited<ReturnType<typeof previewReviewerScoresImport>>;
    };

async function requireReviewerActor() {
  const user = await requireAnyRole(["REVIEWER", "ADMIN", "SUPER_ADMIN"]);
  if (!user.roles.includes("REVIEWER")) {
    throw new Error("Không có quyền Reviewer.");
  }
  return user;
}

export async function previewReviewerScoresImportAction(
  _prev: ReviewerScoreImportActionState | null,
  formData: FormData,
): Promise<ReviewerScoreImportActionState> {
  try {
    const user = await requireReviewerActor();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Chọn file .xlsx để xem trước." };
    }
    if (file.size > MAX_REVIEWER_IMPORT_BYTES) {
      return { ok: false, message: "File quá lớn (tối đa 5MB)." };
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await previewReviewerScoresImport({ reviewerId: user.id, fileBuffer: buffer });

    if (preview.issues.length > 0) {
      const first = preview.issues.map((i) => `Dòng ${i.rowNumber}: ${i.message}`).join("\n");
      return { ok: false, message: first, preview };
    }

    const { create, update, unchanged, skip, errorRows } = preview.summary;
    const message = [
      `Tạo nháp mới: ${create}`,
      `Cập nhật nháp: ${update}`,
      `Không thay đổi: ${unchanged}`,
      `Bỏ qua (trống): ${skip}`,
      errorRows > 0 ? `Lỗi: ${errorRows}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      ok: errorRows === 0,
      message,
      preview,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Không xem trước được file.",
    };
  }
}

export async function applyReviewerScoresImportAction(
  _prev: ReviewerScoreImportActionState | null,
  formData: FormData,
): Promise<ReviewerScoreImportActionState> {
  try {
    const user = await requireReviewerActor();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Chọn lại file .xlsx để lưu nháp." };
    }
    if (file.size > MAX_REVIEWER_IMPORT_BYTES) {
      return { ok: false, message: "File quá lớn (tối đa 5MB)." };
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await applyReviewerScoresImport({
      reviewerId: user.id,
      actorUserId: user.id,
      fileBuffer: buffer,
    });
    revalidatePath("/reviewer");
    return {
      ok: true,
      message: `Đã lưu nháp ${result.applied} bài · không đổi ${result.unchanged} · bỏ qua ${result.skipped}${
        result.errors > 0 ? ` · lỗi ${result.errors}` : ""
      }. Không tự Submit — hãy nộp phiếu trên web khi sẵn sàng.`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Import thất bại.",
    };
  }
}
