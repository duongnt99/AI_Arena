"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  applyInstitutionNormalization,
  assignRegistrationInstitution,
  previewInstitutionNormalization,
} from "@/server/services/institution-normalization-service";

export type InstitutionNormalizationActionState = {
  ok: boolean;
  message: string;
  changes?: Array<{ teamName: string; fromLabel: string; toCode: string; toName: string }>;
};

function rethrowFrameworkError(error: unknown): void {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    (error.digest.startsWith("NEXT_REDIRECT") || error.digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"))
  ) {
    throw error;
  }
}

function formatIssue(issue: { rowNumber: number; message: string }): string {
  return issue.rowNumber > 0 ? `Dòng ${issue.rowNumber}: ${issue.message}` : issue.message;
}

async function readFile(formData: FormData): Promise<{ userId: string; competitionId: string; buffer: Buffer } | { error: string }> {
  const user = await requirePermission("export:pii");
  const competition = await getProductionCompetition();
  if (!competition) return { error: "Chưa có cuộc thi production." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Chọn file .xlsx." };
  if (file.size > 5_000_000) return { error: "File vượt quá 5MB." };
  return { userId: user.id, competitionId: competition.id, buffer: Buffer.from(await file.arrayBuffer()) };
}

export async function previewInstitutionNormalizationAction(
  _prev: InstitutionNormalizationActionState | null,
  formData: FormData,
): Promise<InstitutionNormalizationActionState> {
  try {
    const loaded = await readFile(formData);
    if ("error" in loaded) return { ok: false, message: loaded.error };
    const preview = await previewInstitutionNormalization({
      competitionId: loaded.competitionId,
      fileBuffer: loaded.buffer,
    });
    if (!preview.ok) {
      const lines = preview.issues.slice(0, 12).map(formatIssue);
      const extra = preview.issues.length > 12 ? `\n… và ${preview.issues.length - 12} lỗi khác.` : "";
      return { ok: false, message: `${lines.join("\n")}${extra}`, changes: [] };
    }
    return {
      ok: true,
      message: `Hợp lệ. Sẽ cập nhật ${preview.changes.length} hồ sơ, giữ nguyên ${preview.unchanged} dòng trống hoặc đã đúng.`,
      changes: preview.changes.map((change) => ({
        teamName: String(change.teamName),
        fromLabel: String(change.fromLabel),
        toCode: String(change.toCode),
        toName: String(change.toName),
      })),
    };
  } catch (error) {
    rethrowFrameworkError(error);
    return { ok: false, message: "Không xem trước được file. Kiểm tra lại sheet Normalization và các cột bắt buộc." };
  }
}

export async function applyInstitutionNormalizationAction(
  _prev: InstitutionNormalizationActionState | null,
  formData: FormData,
): Promise<InstitutionNormalizationActionState> {
  try {
    const loaded = await readFile(formData);
    if ("error" in loaded) return { ok: false, message: loaded.error };
    const result = await applyInstitutionNormalization({
      actorUserId: loaded.userId,
      competitionId: loaded.competitionId,
      fileBuffer: loaded.buffer,
    });
    revalidatePath("/admin");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Đã chuẩn hóa ${result.applied} hồ sơ. ${result.unchanged} dòng không đổi. Trường gốc vẫn được giữ.`,
    };
  } catch (error) {
    rethrowFrameworkError(error);
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Import thất bại. Chưa ghi dữ liệu.",
    };
  }
}

export type ManualInstitutionActionState = {
  ok: boolean;
  message: string;
};

export async function assignRegistrationInstitutionAction(
  _prev: ManualInstitutionActionState | null,
  formData: FormData,
): Promise<ManualInstitutionActionState> {
  try {
    const user = await requirePermission("registration:manage");
    const registrationId = String(formData.get("registrationId") ?? "").trim();
    const institutionId = String(formData.get("institutionId") ?? "").trim();
    const reason = String(formData.get("reason") ?? "");
    if (!registrationId) return { ok: false, message: "Thiếu hồ sơ." };
    const result = await assignRegistrationInstitution({
      actorUserId: user.id,
      registrationId,
      institutionId,
      reason,
    });
    if (!result.ok) return { ok: false, message: result.message };
    revalidatePath("/admin");
    revalidatePath("/admin/registrations");
    revalidatePath(`/admin/registrations/${registrationId}`);
    revalidatePath("/dashboard");
    return { ok: true, message: result.message };
  } catch (error) {
    rethrowFrameworkError(error);
    return { ok: false, message: "Không đổi được trường. Chưa ghi dữ liệu." };
  }
}
