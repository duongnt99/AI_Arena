"use server";

import { revalidatePath } from "next/cache";
import { requireAnyRole, requirePermission } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  assignMatchJudges,
  controlTimer,
  setCurrentMatch,
  setMatchStatus,
} from "@/server/services/match-service";
import {
  ensureGroupRankingSessionTimers,
  finalizeSessionResult,
  initializeGroupRankingFinals,
  publishSessionResults,
  recordManualSessionVerdict,
  reopenSessionFinalization,
} from "@/server/services/final-session-service";

export type FinalsAdminState = { ok: boolean; message: string };

function fail(error: unknown): FinalsAdminState {
  return { ok: false, message: error instanceof Error ? error.message : "Không thực hiện được." };
}

async function revalidateFinals(matchId?: string) {
  revalidatePath("/admin/bracket");
  revalidatePath("/admin/scoring");
  revalidatePath("/scoreboard");
  revalidatePath("/judge");
  revalidatePath("/admin/finals-rehearsal");
  if (matchId) {
    revalidatePath(`/admin/bracket/${matchId}`);
    revalidatePath(`/admin/bracket/${matchId}/man-hinh`);
    revalidatePath(`/judge/matches/${matchId}`);
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { competitionId: true },
    });
    const run = match
      ? await prisma.finalsRehearsalRun.findFirst({
          where: { competitionId: match.competitionId, status: "ACTIVE" },
          select: { id: true },
        })
      : null;
    if (run) {
      revalidatePath(`/admin/finals-rehearsal/${run.id}`);
      revalidatePath(`/admin/finals-rehearsal/${run.id}/man-hinh`);
      revalidatePath(`/admin/finals-rehearsal/${run.id}/venue`);
      revalidatePath(`/admin/finals-rehearsal/${run.id}/overlay`);
      revalidatePath(`/admin/finals-rehearsal/${run.id}/live-arena`);
    }
  }
}

export async function initializeGroupRankingFinalsAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const competition = await getProductionCompetition();
  if (!competition) return { ok: false, message: "Chưa có cuộc thi chính thức." };
  try {
    const result = await initializeGroupRankingFinals({
      actorUserId: user.id,
      competitionId: competition.id,
      reason: String(formData.get("reason") ?? ""),
    });
    await revalidateFinals();
    return {
      ok: true,
      message: `Đã khởi tạo 3 session CK (rubric khóa v${result.lockedRubricVersionNumber}).`,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function assignGroupSessionJudgesAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await assignMatchJudges({
      actorUserId: user.id,
      matchId,
      judgeIds: formData.getAll("judgeIds").map((value) => String(value)),
      reason: String(formData.get("reason") ?? ""),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã gán giám khảo cho session." };
  } catch (error) {
    return fail(error);
  }
}

export async function openGroupSessionAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await ensureGroupRankingSessionTimers(matchId);
    await setCurrentMatch({
      actorUserId: user.id,
      matchId,
      reason: String(formData.get("reason") ?? "Mở session vòng CK"),
    });
    await setMatchStatus({
      actorUserId: user.id,
      matchId,
      status: String(formData.get("status") ?? "READY"),
      reason: String(formData.get("reason") ?? "Mở session vòng CK"),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã mở session." };
  } catch (error) {
    return fail(error);
  }
}

export async function startGroupSessionJudgingAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await setMatchStatus({
      actorUserId: user.id,
      matchId,
      status: "SCORING",
      reason: String(formData.get("reason") ?? "Bắt đầu chấm session"),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã mở chấm điểm cho session." };
  } catch (error) {
    return fail(error);
  }
}

export async function lockGroupSessionAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await setMatchStatus({
      actorUserId: user.id,
      matchId,
      status: "LOCKED",
      reason: String(formData.get("reason") ?? "Khóa session"),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã khóa session." };
  } catch (error) {
    return fail(error);
  }
}

export async function finalizeGroupSessionAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    const result = await finalizeSessionResult({
      actorUserId: user.id,
      matchId,
      expectedVersion: Number(formData.get("expectedVersion") ?? 0),
      reason: String(formData.get("reason") ?? ""),
    });
    await revalidateFinals(matchId);
    return {
      ok: true,
      message:
        result.resultStatus === "NEEDS_VERDICT"
          ? "Cần quyết định hòa trước khi chốt đội đi tiếp."
          : "Đã chốt kết quả (FINALIZED, chưa công bố).",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function reopenGroupSessionFinalizationAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN"]);
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await reopenSessionFinalization({
      actorUserId: user.id,
      matchId,
      expectedVersion: Number(formData.get("expectedVersion") ?? 0),
      reason: String(formData.get("reason") ?? ""),
      confirmation: String(formData.get("confirmation") ?? ""),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã mở lại kết quả session. Có thể chấm lại và finalize." };
  } catch (error) {
    return fail(error);
  }
}

export async function publishGroupSessionAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await publishSessionResults({
      actorUserId: user.id,
      matchId,
      expectedVersion: Number(formData.get("expectedVersion") ?? 0),
      reason: String(formData.get("reason") ?? ""),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã công bố kết quả session (PUBLISHED)." };
  } catch (error) {
    return fail(error);
  }
}

export async function recordGroupSessionVerdictAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await recordManualSessionVerdict({
      actorUserId: user.id,
      matchId,
      qualifiedFinalistIds: formData.getAll("qualifiedFinalistIds").map((value) => String(value)),
      reason: String(formData.get("reason") ?? ""),
      expectedVersion: Number(formData.get("expectedVersion") ?? 0),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã lưu quyết định hòa. Tiếp tục Chốt kết quả." };
  } catch (error) {
    return fail(error);
  }
}

export async function setGroupSessionPhaseAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  const status = String(formData.get("status") ?? "");
  try {
    await setMatchStatus({
      actorUserId: user.id,
      matchId,
      status,
      reason: String(formData.get("reason") ?? `Chuyển phase ${status}`),
    });
    await revalidateFinals(matchId);
    return { ok: true, message: `Đã chuyển session sang ${status}.` };
  } catch (error) {
    return fail(error);
  }
}

export async function controlSessionTimerAction(
  _prev: FinalsAdminState,
  formData: FormData,
): Promise<FinalsAdminState> {
  const user = await requirePermission("bracket:manage");
  const matchId = String(formData.get("matchId") ?? "");
  try {
    await controlTimer({
      actorUserId: user.id,
      matchId,
      kind: String(formData.get("kind") ?? "SPRINT") as "SPRINT" | "PITCH" | "VERDICT",
      action: String(formData.get("timerAction") ?? "start") as "start" | "pause" | "resume",
    });
    await revalidateFinals(matchId);
    return { ok: true, message: "Đã cập nhật đồng hồ." };
  } catch (error) {
    return fail(error);
  }
}
