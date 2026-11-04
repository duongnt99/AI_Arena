"use server";

import { revalidatePath } from "next/cache";
import { requireAnyRole } from "@/lib/auth/guards";
import type { FinalsTimerKind } from "@/server/domain/finals-timer-duration";
import {
  getRehearsalDurationSyncPreview,
  resetRehearsalRunTimerKind,
  syncRehearsalDurationsFromProductionSettings,
} from "@/server/services/finals-rehearsal-service";

export async function previewRehearsalDurationSyncAction(runId: string) {
  try {
    await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
    const preview = await getRehearsalDurationSyncPreview(runId);
    return { ok: true as const, rows: preview.rows };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không tải được xem trước.",
    };
  }
}

export async function syncRehearsalDurationsAction(runId: string) {
  try {
    const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
    const { sync } = await syncRehearsalDurationsFromProductionSettings({
      runId,
      actorUserId: user.id,
    });
    revalidatePath(`/admin/finals-rehearsal/${runId}`);
    const parts: string[] = [];
    if (sync.idleUpdated > 0) parts.push(`${sync.idleUpdated} IDLE`);
    if (sync.pausedDurationUpdated > 0) parts.push(`${sync.pausedDurationUpdated} PAUSED (chuẩn)`);
    if (sync.runningSkipped > 0) parts.push(`${sync.runningSkipped} RUNNING giữ nguyên`);
    if (sync.completedDurationUpdated > 0) parts.push(`${sync.completedDurationUpdated} COMPLETED`);
    return {
      ok: true as const,
      message: parts.length
        ? `Đã đồng bộ. Cập nhật timer: ${parts.join(", ")}.`
        : "Đã đồng bộ cài đặt rehearsal (không có timer để cập nhật).",
    };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không đồng bộ được.",
    };
  }
}

export async function resetRehearsalTimerKindAction(runId: string, kind: FinalsTimerKind) {
  try {
    await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
    const { updated } = await resetRehearsalRunTimerKind({ runId, kind });
    revalidatePath(`/admin/finals-rehearsal/${runId}`);
    return {
      ok: true as const,
      message: updated > 0 ? `Đã đặt lại ${updated} đồng hồ ${kind}.` : "Không có đồng hồ IDLE/PAUSED để đặt lại.",
    };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không đặt lại được.",
    };
  }
}
