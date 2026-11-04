"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  parseDatetimeLocalSubmissionClose,
  validateNewSubmissionCloseAt,
} from "@/server/domain/submission-deadline";
import { parseDeadline } from "@/server/domain/deadlines";
import { findLatestSubmissionDeadlineOverride } from "@/server/services/submission-deadline-service";

function requireReason(reason: string): string {
  const trimmed = reason.trim();
  if (trimmed.length < 3) {
    throw new Error("Lý do thay đổi phải có ít nhất 3 ký tự.");
  }
  return trimmed;
}

export async function confirmGlobalSubmissionDeadlineAction(formData: FormData) {
  try {
    const user = await requirePermission("settings:write");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false as const, message: "Không tìm thấy cấu hình cuộc thi." };

    const reason = requireReason(String(formData.get("reason") ?? ""));
    const rawClose = String(formData.get("submissionCloseAt") ?? "");
    const newCloseAt = parseDatetimeLocalSubmissionClose(rawClose, "Hạn nộp Audition");
    if (!newCloseAt) {
      return { ok: false as const, message: "Chọn hạn nộp Audition mới." };
    }
    const now = new Date();
    validateNewSubmissionCloseAt({
      newCloseAtIso: newCloseAt,
      openAtIso: competition.settings.submissionOpenAt,
      now,
      label: "Hạn nộp Audition",
    });

    const oldCloseAt = competition.settings.submissionCloseAt;
    const nextSettings = { ...competition.settings, submissionCloseAt: newCloseAt };
    const updated = await prisma.competition.updateMany({
      where: { id: competition.id, version: competition.version },
      data: {
        settings: nextSettings,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      return {
        ok: false as const,
        message: "Cấu hình đã được cập nhật bởi admin khác. Tải lại trang và thử lại.",
      };
    }

    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "competition.submission_deadline.update",
      entityType: "Competition",
      entityId: competition.id,
      reason,
      before: {
        scope: "GLOBAL",
        oldDeadline: oldCloseAt,
        submissionEnabled: competition.settings.submissionEnabled,
      },
      after: {
        scope: "GLOBAL",
        newDeadline: newCloseAt,
        submissionEnabled: competition.settings.submissionEnabled,
      },
    });

    revalidatePath("/admin/settings");
    revalidatePath("/dashboard/audition");
    revalidatePath("/dashboard");
    return { ok: true as const, message: "Đã cập nhật hạn nộp Audition toàn cuộc thi." };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không cập nhật được hạn nộp.",
    };
  }
}

export async function grantSubmissionDeadlineOverrideAction(formData: FormData) {
  try {
    const user = await requirePermission("submission:manage");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false as const, message: "Không tìm thấy cuộc thi." };

    const submissionId = String(formData.get("submissionId") ?? "");
    const reason = requireReason(String(formData.get("reason") ?? ""));
    const mode = String(formData.get("mode") ?? "custom");
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId, deletedAt: null },
      select: { id: true, registrationId: true, competitionId: true },
    });
    if (!submission || submission.competitionId !== competition.id) {
      return { ok: false as const, message: "Không tìm thấy bài nộp." };
    }

    const now = new Date();
    let newDeadlineIso: string | null = null;
    if (mode === "custom") {
      const raw = String(formData.get("newDeadlineLocal") ?? "");
      newDeadlineIso = parseDatetimeLocalSubmissionClose(raw, "Hạn gia hạn");
    } else {
      const hours = mode === "hours6" ? 6 : mode === "hours12" ? 12 : null;
      const days = mode === "days1" ? 1 : mode === "days2" ? 2 : null;
      const existing = await findLatestSubmissionDeadlineOverride({
        submissionId: submission.id,
        registrationId: submission.registrationId,
      });
      const globalClose = parseDeadline(competition.settings.submissionCloseAt);
      const baseMs = Math.max(
        now.getTime(),
        existing?.newDeadline.getTime() ?? 0,
        globalClose?.getTime() ?? 0,
      );
      const base = new Date(baseMs);
      if (hours) {
        newDeadlineIso = new Date(base.getTime() + hours * 3_600_000).toISOString();
      } else if (days) {
        newDeadlineIso = new Date(base.getTime() + days * 86_400_000).toISOString();
      }
    }
    if (!newDeadlineIso) {
      return { ok: false as const, message: "Chọn thời hạn gia hạn hợp lệ." };
    }
    validateNewSubmissionCloseAt({
      newCloseAtIso: newDeadlineIso,
      openAtIso: competition.settings.submissionOpenAt,
      now,
      label: "Hạn gia hạn",
    });

    const previous = await findLatestSubmissionDeadlineOverride({
      submissionId: submission.id,
      registrationId: submission.registrationId,
    });

    const row = await prisma.deadlineOverride.create({
      data: {
        submissionId: submission.id,
        registrationId: submission.registrationId,
        kind: "submission",
        newDeadline: new Date(newDeadlineIso),
        reason,
        grantedById: user.id,
      },
    });

    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "submission.deadline.override.grant",
      entityType: "Submission",
      entityId: submission.id,
      reason,
      before: {
        scope: "REGISTRATION",
        registrationId: submission.registrationId,
        submissionId: submission.id,
        oldDeadline: previous?.newDeadline.toISOString() ?? competition.settings.submissionCloseAt,
      },
      after: {
        scope: "REGISTRATION",
        registrationId: submission.registrationId,
        submissionId: submission.id,
        newDeadline: newDeadlineIso,
        overrideId: row.id,
      },
    });

    revalidatePath(`/admin/submissions/${submission.id}`);
    revalidatePath("/dashboard/audition");
    return { ok: true as const, message: "Đã gia hạn nộp bài cho đội này." };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không gia hạn được.",
    };
  }
}

export async function revokeSubmissionDeadlineOverrideAction(formData: FormData) {
  try {
    const user = await requirePermission("submission:manage");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false as const, message: "Không tìm thấy cuộc thi." };

    const submissionId = String(formData.get("submissionId") ?? "");
    const reason = requireReason(String(formData.get("reason") ?? ""));
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId, deletedAt: null },
      select: { id: true, registrationId: true, competitionId: true },
    });
    if (!submission || submission.competitionId !== competition.id) {
      return { ok: false as const, message: "Không tìm thấy bài nộp." };
    }

    const previous = await findLatestSubmissionDeadlineOverride({
      submissionId: submission.id,
      registrationId: submission.registrationId,
    });
    if (!previous) {
      return { ok: false as const, message: "Bài này không có gia hạn riêng." };
    }

    await prisma.deadlineOverride.delete({ where: { id: previous.id } });

    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "submission.deadline.override.revoke",
      entityType: "Submission",
      entityId: submission.id,
      reason,
      before: {
        scope: "REGISTRATION",
        registrationId: submission.registrationId,
        submissionId: submission.id,
        oldDeadline: previous.newDeadline.toISOString(),
        overrideId: previous.id,
      },
      after: {
        scope: "REGISTRATION",
        registrationId: submission.registrationId,
        submissionId: submission.id,
        newDeadline: competition.settings.submissionCloseAt,
      },
    });

    revalidatePath(`/admin/submissions/${submission.id}`);
    revalidatePath("/dashboard/audition");
    return { ok: true as const, message: "Đã hủy gia hạn riêng." };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không hủy được gia hạn.",
    };
  }
}
