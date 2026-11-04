import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { notifyUser } from "@/lib/notifications";
import { normalizeAuditReason } from "@/config/field-limits";
import { assertTransition, REGISTRATION_TRANSITIONS } from "@/server/domain/status-transitions";
import {
  canAdminConvertIndividualRegistration,
  shouldMoveIndividualToNeedsUpdateAfterConversion,
} from "@/server/domain/individual-registration-conversion";
import { sendLegacyIndividualConversionEmail } from "@/server/email/registration-update-email";
import { generateCode } from "@/lib/utils";

export type BulkIndividualConversionResult = {
  selected: number;
  converted: number;
  skipped: number;
  notifications: number;
  emailsSent: number;
  emailsFailed: number;
  skippedReasons: Array<{ registrationId: string; code: string; reason: string }>;
};

export async function convertIndividualRegistrationToTeam(params: {
  actorUserId: string;
  registrationId: string;
  message: string;
}): Promise<{ registrationId: string; code: string; teamId: string; emailSent: boolean }> {
  const message = normalizeAuditReason(params.message);
  const registration = await prisma.registration.findFirst({
    where: { id: params.registrationId, deletedAt: null },
    include: {
      owner: { include: { profile: true } },
      team: { include: { members: true } },
      seats: true,
      submissions: { select: { id: true } },
    },
  });
  if (!registration) throw new Error("Không tìm thấy hồ sơ.");
  const eligibility = canAdminConvertIndividualRegistration({ type: registration.type });
  if (!eligibility.ok) throw new Error(eligibility.reason);

  const moveToNeedsUpdate = shouldMoveIndividualToNeedsUpdateAfterConversion(registration.status);
  const competitionId = registration.competitionId;
  const ownerUserId = registration.ownerUserId;

  const result = await prisma.$transaction(async (tx) => {
    let teamId = registration.teamId;

    if (!teamId) {
      const team = await tx.team.create({
        data: {
          competitionId,
          teamName: registration.owner.profile?.fullName
            ? `Đội ${registration.owner.profile.fullName}`
            : `Đội ${registration.code}`,
          teamCode: generateCode("TEAM", 6),
          leaderUserId: ownerUserId,
          invitationCode: generateCode("INV", 8),
          members: {
            create: {
              userId: ownerUserId,
              status: "ACCEPTED",
              roleLabel: "Nhóm trưởng",
              joinedAt: new Date(),
            },
          },
        },
      });
      teamId = team.id;
    } else {
      await tx.team.update({
        where: { id: teamId },
        data: { leaderUserId: ownerUserId },
      });
      await tx.teamMember.upsert({
        where: { teamId_userId: { teamId, userId: ownerUserId } },
        update: { status: "ACCEPTED", roleLabel: "Nhóm trưởng", joinedAt: new Date() },
        create: {
          teamId,
          userId: ownerUserId,
          status: "ACCEPTED",
          roleLabel: "Nhóm trưởng",
          joinedAt: new Date(),
        },
      });
    }

    await tx.registrationSeat.upsert({
      where: { userId_competitionId: { userId: ownerUserId, competitionId } },
      update: { registrationId: registration.id },
      create: {
        userId: ownerUserId,
        competitionId,
        registrationId: registration.id,
      },
    });

    const nextStatus = moveToNeedsUpdate ? "NEEDS_UPDATE" : registration.status;
    if (moveToNeedsUpdate) {
      assertTransition(REGISTRATION_TRANSITIONS, registration.status, "NEEDS_UPDATE", "registration");
    }

    const updated = await tx.registration.updateMany({
      where: { id: registration.id, version: registration.version, type: "INDIVIDUAL" },
      data: {
        type: "TEAM",
        teamId,
        status: nextStatus,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      throw new Error("Hồ sơ vừa được cập nhật bởi thao tác khác.");
    }

    if (moveToNeedsUpdate) {
      await tx.registrationStatusHistory.create({
        data: {
          registrationId: registration.id,
          fromStatus: registration.status,
          toStatus: "NEEDS_UPDATE",
          reason: message,
          actorUserId: params.actorUserId,
        },
      });
    }

    return { teamId };
  });

  await notifyUser({
    userId: ownerUserId,
    title: "Yêu cầu chuyển sang đăng ký đội",
    body: message,
    href: "/dashboard/dang-ky",
  });

  const emailResult = await sendLegacyIndividualConversionEmail({
    to: registration.owner.email,
    adminMessage: message,
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId,
    action: "registration.convert_individual_to_team",
    entityType: "Registration",
    entityId: registration.id,
    after: {
      teamId: result.teamId,
      submissionCount: registration.submissions.length,
      moveToNeedsUpdate,
      emailSent: emailResult.ok,
    },
  });

  return {
    registrationId: registration.id,
    code: registration.code,
    teamId: result.teamId,
    emailSent: emailResult.ok,
  };
}

export async function bulkConvertIndividualRegistrationsToTeam(params: {
  actorUserId: string;
  registrationIds: string[];
  message: string;
}): Promise<BulkIndividualConversionResult> {
  const uniqueIds = [...new Set(params.registrationIds.filter(Boolean))];
  const result: BulkIndividualConversionResult = {
    selected: uniqueIds.length,
    converted: 0,
    skipped: 0,
    notifications: 1,
    emailsSent: 0,
    emailsFailed: 0,
    skippedReasons: [],
  };
  result.notifications = 0;

  if (uniqueIds.length === 0) throw new Error("Chưa chọn hồ sơ nào.");

  for (const registrationId of uniqueIds) {
    try {
      const converted = await convertIndividualRegistrationToTeam({
        actorUserId: params.actorUserId,
        registrationId,
        message: params.message,
      });
      result.converted += 1;
      result.notifications += 1;
      if (converted.emailSent) result.emailsSent += 1;
      else result.emailsFailed += 1;
    } catch (error) {
      result.skipped += 1;
      result.skippedReasons.push({
        registrationId,
        code: registrationId,
        reason: error instanceof Error ? error.message : "Không chuyển được hồ sơ.",
      });
    }
  }

  return result;
}
