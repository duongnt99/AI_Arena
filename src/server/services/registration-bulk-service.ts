import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { notifyUser } from "@/lib/notifications";
import { normalizeAuditReason } from "@/config/field-limits";
import { assertTransition, REGISTRATION_TRANSITIONS } from "@/server/domain/status-transitions";
import { getRegistrationMissingProfileInfo } from "@/server/domain/registration-missing-info";
import {
  sendPersonalProfileUpdateRequestEmail,
  sendRegistrationUpdateRequestEmail,
} from "@/server/email/registration-update-email";

const BULK_NEEDS_UPDATE_ELIGIBLE_FROM = new Set(["SUBMITTED", "UNDER_REVIEW", "INELIGIBLE"]);

export type BulkNeedsUpdateResult = {
  selected: number;
  updated: number;
  renotified: number;
  skipped: number;
  notifications: number;
  emailsSent: number;
  emailsFailed: number;
  skippedReasons: Array<{ registrationId: string; code: string; reason: string }>;
};

export async function bulkRequestRegistrationUpdate(params: {
  actorUserId: string;
  registrationIds: string[];
  message: string;
  idempotencyKey?: string;
}): Promise<BulkNeedsUpdateResult> {
  const message = normalizeAuditReason(params.message);
  const uniqueIds = [...new Set(params.registrationIds.filter(Boolean))];
  const result: BulkNeedsUpdateResult = {
    selected: uniqueIds.length,
    updated: 0,
    renotified: 0,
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
      owner: { include: { profile: { include: { institutionRef: true } } } },
      team: {
        include: {
          members: {
            where: { status: "ACCEPTED" },
            include: { user: { include: { profile: { include: { institutionRef: true } } } } },
          },
        },
      },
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

    const missingInfo = getRegistrationMissingProfileInfo({
      type: registration.type,
      ownerUserId: registration.ownerUserId,
      owner: {
        id: registration.owner.id,
        email: registration.owner.email,
        name: registration.owner.name,
        profile: registration.owner.profile,
      },
      team: registration.team
        ? {
            members: registration.team.members.map((member) => ({
              status: member.status,
              user: {
                id: member.user.id,
                email: member.user.email,
                name: member.user.name,
                profile: member.user.profile,
              },
            })),
          }
        : null,
    });

    const canTransition =
      registration.status === "NEEDS_UPDATE" ||
      (BULK_NEEDS_UPDATE_ELIGIBLE_FROM.has(registration.status) &&
        REGISTRATION_TRANSITIONS[registration.status]?.includes("NEEDS_UPDATE"));

    if (!canTransition) {
      result.skipped += 1;
      result.skippedReasons.push({
        registrationId,
        code: registration.code,
        reason: `Trạng thái ${registration.status} không thể chuyển sang Yêu cầu cập nhật.`,
      });
      continue;
    }

    if (registration.status === "NEEDS_UPDATE") {
      result.renotified += 1;
    } else {
      try {
        assertTransition(REGISTRATION_TRANSITIONS, registration.status, "NEEDS_UPDATE", "registration");
        const updated = await prisma.$transaction(async (tx) => {
          const changed = await tx.registration.updateMany({
            where: { id: registration.id, version: registration.version, status: registration.status },
            data: {
              status: "NEEDS_UPDATE",
              version: { increment: 1 },
            },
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
        result.updated += 1;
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
      title: "Yêu cầu cập nhật hồ sơ đăng ký",
      body: message,
      href: "/dashboard/dang-ky",
    });
    result.notifications += 1;

    const ownerEmailResult = await sendRegistrationUpdateRequestEmail({
      to: registration.owner.email,
      adminMessage: message,
    });
    if (ownerEmailResult.ok) result.emailsSent += 1;
    else result.emailsFailed += 1;

    const notifiedMemberIds = new Set<string>([registration.ownerUserId]);
    for (const member of missingInfo.members) {
      if (notifiedMemberIds.has(member.userId)) continue;
      notifiedMemberIds.add(member.userId);
      const memberUser = registration.team?.members.find((item) => item.user.id === member.userId)?.user;
      if (!memberUser) continue;

      await notifyUser({
        userId: member.userId,
        title: "Yêu cầu cập nhật hồ sơ cá nhân",
        body: `Bạn cần cập nhật hồ sơ cá nhân. ${message}`,
        href: "/dashboard/ho-so",
      });
      result.notifications += 1;

      const memberEmailResult = await sendPersonalProfileUpdateRequestEmail({
        to: memberUser.email,
        adminMessage: message,
      });
      if (memberEmailResult.ok) result.emailsSent += 1;
      else result.emailsFailed += 1;
    }
  }

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: registrations[0]?.competitionId,
    action: "registration.bulk_needs_update",
    entityType: "Registration",
    entityId: uniqueIds.join(","),
    after: {
      selected: result.selected,
      updated: result.updated,
      renotified: result.renotified,
      skipped: result.skipped,
      notifications: result.notifications,
      emailsSent: result.emailsSent,
      emailsFailed: result.emailsFailed,
      message,
    },
  });

  return result;
}
