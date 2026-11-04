import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { notifyUser } from "@/lib/notifications";
import { normalizeAuditReason } from "@/config/field-limits";
import { assertTransition, REGISTRATION_TRANSITIONS } from "@/server/domain/status-transitions";
import { canBulkReopenSoloTeamForMemberUpdate } from "@/server/domain/registration-team-roster";
import { countAcceptedTeamMembers } from "@/server/domain/team-rules";
import { sendTeamMemberSupplementRequestEmail } from "@/server/email/registration-update-email";

export type BulkSoloTeamNeedsUpdateResult = {
  selected: number;
  eligible: number;
  updatedToNeedsUpdate: number;
  alreadyNeedsUpdate: number;
  skipped: number;
  notifications: number;
  emailsSent: number;
  emailsFailed: number;
  skippedReasons: Array<{ registrationId: string; code: string; reason: string }>;
};

export async function bulkRequestSoloTeamMemberUpdate(params: {
  actorUserId: string;
  registrationIds: string[];
  message: string;
}): Promise<BulkSoloTeamNeedsUpdateResult> {
  const message = normalizeAuditReason(params.message);
  const uniqueIds = [...new Set(params.registrationIds.filter(Boolean))];
  const result: BulkSoloTeamNeedsUpdateResult = {
    selected: uniqueIds.length,
    eligible: 0,
    updatedToNeedsUpdate: 0,
    alreadyNeedsUpdate: 0,
    skipped: 0,
    notifications: 0,
    emailsSent: 0,
    emailsFailed: 0,
    skippedReasons: [],
  };

  if (uniqueIds.length === 0) {
    throw new Error("Chưa chọn hồ sơ nào.");
  }

  const registrations = await prisma.registration.findMany({
    where: { id: { in: uniqueIds }, deletedAt: null },
    include: {
      owner: true,
      team: { include: { members: true } },
    },
  });
  const registrationMap = new Map(registrations.map((item) => [item.id, item]));
  for (const registrationId of uniqueIds) {
    const registration = registrationMap.get(registrationId);
    if (!registration) {
      result.skipped += 1;
      result.skippedReasons.push({
        registrationId,
        code: registrationId,
        reason: "Không tìm thấy hồ sơ.",
      });
      continue;
    }

    const acceptedMemberCount = registration.team
      ? countAcceptedTeamMembers(registration.team.members)
      : 0;

    if (!canBulkReopenSoloTeamForMemberUpdate({
      type: registration.type,
      acceptedMemberCount,
      status: registration.status,
      transitions: REGISTRATION_TRANSITIONS,
    })) {
      result.skipped += 1;
      const reason =
        registration.type !== "TEAM"
          ? "Hồ sơ không phải đăng ký đội."
          : acceptedMemberCount !== 1
            ? `Đội có ${acceptedMemberCount} thành viên — không thuộc nhóm thiếu thành viên.`
            : `Trạng thái ${registration.status} không thể chuyển sang Yêu cầu cập nhật.`;
      result.skippedReasons.push({
        registrationId,
        code: registration.code,
        reason,
      });
      continue;
    }

    result.eligible += 1;

    if (registration.status === "NEEDS_UPDATE") {
      result.alreadyNeedsUpdate += 1;
    } else {
      try {
        assertTransition(REGISTRATION_TRANSITIONS, registration.status, "NEEDS_UPDATE", "registration");
        const updated = await prisma.$transaction(async (tx) => {
          const changed = await tx.registration.updateMany({
            where: { id: registration.id, version: registration.version, status: registration.status },
            data: { status: "NEEDS_UPDATE", version: { increment: 1 } },
          });
          if (changed.count === 0) return 0;
          await tx.registrationStatusHistory.create({
            data: {
              registrationId: registration.id,
              fromStatus: registration.status,
              toStatus: "NEEDS_UPDATE",
              reason: message,
              actorUserId: params.actorUserId,
            },
          });
          return changed.count;
        });
        if (updated === 0) {
          result.skipped += 1;
          result.skippedReasons.push({
            registrationId,
            code: registration.code,
            reason: "Hồ sơ vừa được cập nhật bởi thao tác khác.",
          });
          continue;
        }
        result.updatedToNeedsUpdate += 1;
      } catch (error) {
        result.skipped += 1;
        result.skippedReasons.push({
          registrationId,
          code: registration.code,
          reason: error instanceof Error ? error.message : "Không cập nhật được trạng thái.",
        });
        continue;
      }
    }

    await notifyUser({
      userId: registration.ownerUserId,
      title: "Yêu cầu bổ sung thành viên đội thi",
      body: message,
      href: "/dashboard/dang-ky",
    });
    result.notifications += 1;

    const emailResult = await sendTeamMemberSupplementRequestEmail({
      to: registration.owner.email,
      adminMessage: message,
    });
    if (emailResult.ok) result.emailsSent += 1;
    else result.emailsFailed += 1;
  }

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: registrations[0]?.competitionId,
    action: "registration.bulk_solo_team_needs_update",
    entityType: "Registration",
    entityId: uniqueIds.join(","),
    after: result,
  });

  return result;
}
