"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { bulkRequestRegistrationUpdate } from "@/server/services/registration-bulk-service";
import { bulkRequestSoloTeamMemberUpdate } from "@/server/services/registration-bulk-solo-service";
import {
  broadcastTeamParticipationReminder,
  previewCompetitionParticipantBroadcast,
} from "@/server/services/participant-broadcast-service";
import { bulkConvertIndividualRegistrationsToTeam } from "@/server/services/registration-individual-conversion-service";

export async function bulkRequestRegistrationUpdateAction(params: {
  registrationIds: string[];
  message: string;
}) {
  const user = await requirePermission("registration:manage");
  try {
    const data = await bulkRequestRegistrationUpdate({
      actorUserId: user.id,
      registrationIds: params.registrationIds,
      message: params.message,
    });
    revalidatePath("/admin/registrations");
    revalidatePath("/admin");
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không gửi được yêu cầu cập nhật.",
    };
  }
}

export async function bulkRequestSoloTeamMemberUpdateAction(params: {
  registrationIds: string[];
  message: string;
}) {
  const user = await requirePermission("registration:manage");
  try {
    const data = await bulkRequestSoloTeamMemberUpdate({
      actorUserId: user.id,
      registrationIds: params.registrationIds,
      message: params.message,
    });
    revalidatePath("/admin/registrations");
    revalidatePath("/admin");
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không gửi được yêu cầu bổ sung thành viên.",
    };
  }
}

export async function bulkConvertIndividualToTeamAction(params: {
  registrationIds: string[];
  message: string;
}) {
  const user = await requirePermission("registration:manage");
  try {
    const data = await bulkConvertIndividualRegistrationsToTeam({
      actorUserId: user.id,
      registrationIds: params.registrationIds,
      message: params.message,
    });
    revalidatePath("/admin/registrations");
    revalidatePath("/admin");
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không chuyển được hồ sơ cá nhân.",
    };
  }
}

export async function previewParticipantBroadcastAction() {
  await requirePermission("registration:manage");
  try {
    const data = await previewCompetitionParticipantBroadcast();
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không tải được danh sách người nhận.",
    };
  }
}

export async function broadcastTeamParticipationReminderAction(params: {
  subject: string;
  message: string;
  sendNotification: boolean;
  sendEmail: boolean;
  confirmed: boolean;
}) {
  const user = await requirePermission("registration:manage");
  if (!params.confirmed) {
    return { ok: false as const, message: "Cần xác nhận trước khi gửi thông báo." };
  }
  try {
    const data = await broadcastTeamParticipationReminder({
      actorUserId: user.id,
      subject: params.subject,
      message: params.message,
      sendNotification: params.sendNotification,
      sendEmail: params.sendEmail,
    });
    revalidatePath("/admin/registrations");
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không gửi được thông báo.",
    };
  }
}
