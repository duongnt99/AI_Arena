"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import {
  adminReopenAuditionReviewAssignment,
  adminReopenJudgeScore,
} from "@/server/services/score-reopen-service";

export type ScoreReopenActionState = { ok: boolean; message: string };

export async function adminReopenAuditionReviewAction(
  _prev: ScoreReopenActionState,
  formData: FormData,
): Promise<ScoreReopenActionState> {
  try {
    const user = await requirePermission("score:reopen");
    const assignmentId = String(formData.get("assignmentId") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim();
    const confirm = String(formData.get("confirm") ?? "").trim();
    if (!assignmentId) return { ok: false, message: "Thiếu phân công reviewer." };
    if (confirm !== "MO_LAI") {
      return { ok: false, message: "Gõ MO_LAI để xác nhận mở lại phiếu." };
    }
    await adminReopenAuditionReviewAssignment({
      actorUserId: user.id,
      assignmentId,
      reason,
    });
    const revalidate = String(formData.get("revalidatePath") ?? "").trim();
    if (revalidate) revalidatePath(revalidate);
    revalidatePath("/admin/submissions");
    return { ok: true, message: "Đã mở lại phiếu chấm. Reviewer có thể chỉnh sửa và nộp lại." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không mở lại được phiếu." };
  }
}

export async function adminReopenJudgeScoreAction(
  _prev: ScoreReopenActionState,
  formData: FormData,
): Promise<ScoreReopenActionState> {
  try {
    const user = await requirePermission("score:reopen");
    const judgeScoreId = String(formData.get("judgeScoreId") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim();
    const confirm = String(formData.get("confirm") ?? "").trim();
    const revalidate = String(formData.get("revalidatePath") ?? "").trim();
    if (!judgeScoreId) return { ok: false, message: "Thiếu phiếu chấm." };
    if (confirm !== "MO_LAI") {
      return { ok: false, message: "Gõ MO_LAI để xác nhận mở lại phiếu." };
    }
    await adminReopenJudgeScore({
      actorUserId: user.id,
      judgeScoreId,
      reason,
    });
    if (revalidate) revalidatePath(revalidate);
    revalidatePath("/admin/scoring");
    revalidatePath("/admin/bracket");
    return { ok: true, message: "Đã mở lại phiếu chấm. Giám khảo có thể chỉnh sửa và nộp lại." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không mở lại được phiếu." };
  }
}
