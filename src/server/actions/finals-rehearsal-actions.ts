"use server";

import { revalidatePath } from "next/cache";
import { requireAnyRole, requirePermission, requireUser } from "@/lib/auth/guards";
import { getCompetitionById, updateCompetitionSettings } from "@/server/services/competition-service";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { writeAuditLog } from "@/lib/audit";
import {
  countRehearsalEntitiesForCleanup,
  bootstrapRehearsalDuelTopTwo,
  createFinalsRehearsalRun,
  deleteFinalsRehearsalRun,
} from "@/server/services/finals-rehearsal-service";

export async function bootstrapRehearsalDuelTopTwoAction(runId: string, reason: string) {
  const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const result = await bootstrapRehearsalDuelTopTwo({
    runId,
    actorUserId: user.id,
    reason,
  });
  revalidatePath(`/admin/finals-rehearsal/${runId}`);
  revalidatePath(`/admin/finals-rehearsal/${runId}/duel`);
  revalidatePath(`/dashboard/finals-rehearsal/${runId}`);
  return { ok: true as const, ...result };
}

export async function createRehearsalRunAction() {
  const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const { runId, manifest } = await createFinalsRehearsalRun(user.id);
  revalidatePath("/admin/finals-rehearsal");
  return { ok: true as const, runId, credentials: manifest.credentials };
}

export async function previewRehearsalCleanupAction(runId: string) {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const counts = await countRehearsalEntitiesForCleanup(runId);
  return { ok: true as const, counts };
}

export async function deleteRehearsalRunAction(runId: string, confirmation: string) {
  const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const result = await deleteFinalsRehearsalRun({
    runId,
    actorUserId: user.id,
    confirmation,
  });
  revalidatePath("/admin/finals-rehearsal");
  revalidatePath(`/admin/finals-rehearsal/${runId}`);
  return { ok: true as const, ...result };
}

export async function assertRehearsalParticipantAction(runId: string) {
  const user = await requireUser();
  return { ok: true as const, userId: user.id, runId };
}

export async function setRehearsalPublicScoresEnabledAction(
  runId: string,
  enabled: boolean,
): Promise<{ ok: boolean; message: string }> {
  try {
    const user = await requirePermission("bracket:manage");
    const run = await getActiveRehearsalRun(runId);
    if (!run) {
      return { ok: false, message: "Không tìm thấy rehearsal run." };
    }
    const competition = await getCompetitionById(run.competitionId);
    if (!competition) {
      return { ok: false, message: "Không tìm thấy competition rehearsal." };
    }
    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        publicScoresEnabled: enabled,
      },
      reason: enabled ? "REHEARSAL_PUBLIC_SCORES_ENABLED" : "REHEARSAL_PUBLIC_SCORES_DISABLED",
    });
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: enabled ? "REHEARSAL_PUBLIC_SCORES_ENABLED" : "REHEARSAL_PUBLIC_SCORES_DISABLED",
      entityType: "Competition",
      entityId: competition.id,
      after: { publicScoresEnabled: enabled, rehearsalRunId: runId },
    });
    revalidatePath(`/admin/finals-rehearsal/${runId}`);
    revalidatePath(`/api/rehearsal/${runId}/finals-arena`);
    return {
      ok: true,
      message: enabled
        ? "Đã bật hiển thị điểm trên Live Arena rehearsal."
        : "Đã tắt hiển thị điểm trên Live Arena rehearsal.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Không thể cập nhật hiển thị điểm rehearsal. Vui lòng thử lại.",
    };
  }
}

export async function setRehearsalVenueScreenThumbnailsEnabledAction(
  runId: string,
  enabled: boolean,
): Promise<{ ok: boolean; message: string }> {
  try {
    const user = await requirePermission("bracket:manage");
    const run = await getActiveRehearsalRun(runId);
    if (!run) return { ok: false, message: "Không tìm thấy rehearsal run." };
    const competition = await getCompetitionById(run.competitionId);
    if (!competition) return { ok: false, message: "Không tìm thấy competition rehearsal." };
    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: { ...competition.settings, venueScreenThumbnailsEnabled: enabled },
      reason: enabled ? "REHEARSAL_VENUE_THUMBNAILS_ON" : "REHEARSAL_VENUE_THUMBNAILS_OFF",
    });
    revalidatePath(`/admin/finals-rehearsal/${runId}`);
    revalidatePath(`/admin/finals-rehearsal/${runId}/venue`);
    revalidatePath("/stage/venue");
    return {
      ok: true,
      message: enabled ? "Đã bật thumbnail Venue rehearsal." : "Đã tắt thumbnail Venue rehearsal.",
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Không thể cập nhật thumbnail Venue rehearsal.",
    };
  }
}
