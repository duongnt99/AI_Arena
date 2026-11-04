"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/guards";
import { hasPermission } from "@/server/domain/permissions";
import {
  executeBulkReviewSubmit,
  previewBulkReviewSubmit,
  type BulkSubmitPreview,
  type BulkSubmitResultItem,
} from "@/server/services/reviewer-bulk-submit-service";

export type ReviewerBulkSubmitActionState =
  | { ok: true; preview?: BulkSubmitPreview; results?: BulkSubmitResultItem[]; message?: string }
  | { ok: false; message: string };

function assertReviewerActor(user: { id: string; roles: string[] }) {
  if (!hasPermission(user.roles as Parameters<typeof hasPermission>[0], "review:score")) {
    throw new Error("Không có quyền.");
  }
  if (!user.roles.includes("REVIEWER") && !user.roles.includes("ADMIN") && !user.roles.includes("SUPER_ADMIN")) {
    throw new Error("Chỉ reviewer được nộp phiếu.");
  }
}

export async function previewBulkReviewSubmitAction(): Promise<ReviewerBulkSubmitActionState> {
  const user = await requireUser();
  assertReviewerActor(user);
  try {
    const preview = await previewBulkReviewSubmit(user.id);
    return {
      ok: true,
      preview,
      message: `${preview.eligible.length} phiếu đủ điều kiện; ${preview.invalid.length} chưa hợp lệ; ${preview.alreadySubmitted.length} đã nộp; ${preview.locked.length} khóa.`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không thể xem trước." };
  }
}

export async function confirmBulkReviewSubmitAction(formData: FormData): Promise<ReviewerBulkSubmitActionState> {
  const user = await requireUser();
  assertReviewerActor(user);
  const raw = String(formData.get("assignmentIds") ?? "[]");
  let assignmentIds: string[] = [];
  try {
    assignmentIds = JSON.parse(raw) as string[];
  } catch {
    return { ok: false, message: "Danh sách phiếu không hợp lệ." };
  }
  if (!Array.isArray(assignmentIds) || assignmentIds.length === 0) {
    return { ok: false, message: "Không có phiếu được chọn." };
  }
  try {
    const results = await executeBulkReviewSubmit({
      reviewerId: user.id,
      confirmAssignmentIds: assignmentIds,
    });
    revalidatePath("/reviewer");
    for (const item of results) {
      revalidatePath(`/reviewer/${item.assignmentId}`);
    }
    revalidatePath("/admin/finalists");
    const okCount = results.filter((r) => r.ok).length;
    return {
      ok: true,
      results,
      message: `Hoàn tất: ${okCount}/${results.length} phiếu nộp thành công.`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không thể nộp hàng loạt." };
  }
}
