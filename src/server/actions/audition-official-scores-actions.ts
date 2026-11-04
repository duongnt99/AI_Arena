"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  applyAuditionAdminNormalizedImport,
  previewAuditionAdminNormalizedImport,
} from "@/server/services/audition-admin-normalized-service";
import { assessAuditionOfficialExportGate } from "@/server/services/audition-official-export-service";

export type OfficialScoresActionState = {
  ok: boolean;
  message: string;
  preview?: Awaited<ReturnType<typeof previewAuditionAdminNormalizedImport>>;
  gate?: Awaited<ReturnType<typeof assessAuditionOfficialExportGate>>;
};

export async function previewOfficialScoresImportAction(
  _prev: OfficialScoresActionState | null,
  formData: FormData,
): Promise<OfficialScoresActionState> {
  try {
    await requirePermission("finalist:manage");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Chọn file Excel điểm chuẩn." };
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await previewAuditionAdminNormalizedImport({
      competitionId: competition.id,
      fileBuffer: buffer,
      fileName: file.name,
    });
    const gate = await assessAuditionOfficialExportGate(competition.id);
    return {
      ok: preview.ok,
      message: preview.ok
        ? `Hợp lệ ${preview.rows.length} bài — xem bảng so sánh trước khi áp dụng.`
        : preview.errors.join(" "),
      preview,
      gate,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Preview thất bại." };
  }
}

export async function applyOfficialScoresImportAction(
  _prev: OfficialScoresActionState | null,
  formData: FormData,
): Promise<OfficialScoresActionState> {
  try {
    const user = await requirePermission("finalist:manage");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
    const file = formData.get("file");
    const reason = String(formData.get("reason") ?? "").trim();
    const confirm = String(formData.get("confirm") ?? "").trim();
    const expectedFingerprint = String(formData.get("expectedFingerprint") ?? "").trim();
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Chọn lại file Excel để áp dụng." };
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await applyAuditionAdminNormalizedImport({
      actorUserId: user.id,
      competitionId: competition.id,
      reason,
      confirm,
      fileBuffer: buffer,
      fileName: file.name,
      expectedFingerprint,
    });
    revalidatePath("/admin/finalists");
    revalidatePath("/admin/audition-reviewer-monitoring");
    return {
      ok: true,
      message: `Đã kích hoạt bảng điểm chuẩn BTC (${result.rowCount} bài). Batch ${result.batchId}.`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Áp dụng thất bại." };
  }
}
