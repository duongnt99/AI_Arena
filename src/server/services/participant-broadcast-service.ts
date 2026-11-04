import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { notifyUser } from "@/lib/notifications";
import { normalizeAuditReason } from "@/config/field-limits";
import { requireProductionCompetition } from "@/server/services/competition-service";
import { sendParticipantBroadcastEmail } from "@/server/email/registration-update-email";
import { dedupeRecipients } from "@/server/domain/email";

const STAFF_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR", "REVIEWER", "JUDGE"]);

export type ParticipantBroadcastPreview = {
  recipientCount: number;
  semantics: string;
};

export type ParticipantBroadcastResult = {
  recipientCount: number;
  notifications: number;
  emailsSent: number;
  emailsFailed: number;
};

/**
 * Distinct active users holding a registration seat in the production competition.
 * Excludes accounts with any active staff role assignment.
 */
export async function previewCompetitionParticipantBroadcast(): Promise<ParticipantBroadcastPreview> {
  const recipients = await listCompetitionParticipantRecipients();
  return {
    recipientCount: recipients.length,
    semantics:
      "Người dùng ACTIVE có RegistrationSeat trong cuộc thi hiện tại, loại tài khoản BTC/reviewer/judge.",
  };
}

export async function listCompetitionParticipantRecipients() {
  const competition = await requireProductionCompetition();
  const seats = await prisma.registrationSeat.findMany({
    where: {
      competitionId: competition.id,
      user: { status: "ACTIVE", deletedAt: null },
    },
    select: {
      user: {
        select: {
          id: true,
          email: true,
          emailNormalized: true,
          name: true,
          roleAssignments: {
            where: { revokedAt: null },
            select: { role: true },
          },
        },
      },
    },
  });

  const users = seats
    .map((seat) => seat.user)
    .filter((user) => !user.roleAssignments.some((assignment) => STAFF_ROLES.has(assignment.role)));

  return dedupeRecipients(users);
}

export async function broadcastTeamParticipationReminder(params: {
  actorUserId: string;
  subject: string;
  message: string;
  sendNotification: boolean;
  sendEmail: boolean;
}): Promise<ParticipantBroadcastResult> {
  const subject = params.subject.trim();
  const message = normalizeAuditReason(params.message);
  if (subject.length < 3) throw new Error("Tiêu đề thông báo quá ngắn.");
  if (!params.sendNotification && !params.sendEmail) {
    throw new Error("Chọn ít nhất một kênh gửi (thông báo hoặc email).");
  }

  const recipients = await listCompetitionParticipantRecipients();
  if (recipients.length === 0) throw new Error("Không tìm thấy thí sinh hợp lệ để gửi.");

  const result: ParticipantBroadcastResult = {
    recipientCount: recipients.length,
    notifications: 0,
    emailsSent: 0,
    emailsFailed: 0,
  };

  const broadcastId = `team-participation-reminder:${Date.now()}`;

  for (const recipient of recipients) {
    if (params.sendNotification) {
      await notifyUser({
        id: `${broadcastId}:${recipient.id}`,
        userId: recipient.id,
        title: subject,
        body: message,
        href: "/dashboard/dang-ky",
      });
      result.notifications += 1;
    }
    if (params.sendEmail) {
      const emailResult = await sendParticipantBroadcastEmail({
        to: recipient.email,
        subject,
        adminMessage: message,
      });
      if (emailResult.ok) result.emailsSent += 1;
      else result.emailsFailed += 1;
    }
  }

  const competition = await requireProductionCompetition();
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: competition.id,
    action: "participant.broadcast.team_participation_reminder",
    entityType: "Competition",
    entityId: competition.id,
    after: {
      subject,
      sendNotification: params.sendNotification,
      sendEmail: params.sendEmail,
      ...result,
    },
  });

  return result;
}
