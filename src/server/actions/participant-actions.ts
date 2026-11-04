"use server";

import { nanoid } from "nanoid";
import {
  acceptTeamInvitation,
  createRegistrationDraft,
  declineTeamInvitation,
  saveProfile,
  confirmParticipantInstitution,
  submitRegistration,
  inviteTeamMember,
  updateTeamName,
} from "@/server/services/registration-service";
import { requireUser } from "@/lib/auth/guards";
import { parseAuditionFormData } from "@/server/domain/audition-form";
import { autosaveAudition, submitAudition } from "@/server/services/submission-service";
import { revalidatePath } from "next/cache";

function revalidateAuditionPaths() {
  revalidatePath("/dashboard/audition");
  revalidatePath("/dashboard");
  revalidatePath("/admin/submissions");
}

function revalidateRegistrationPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dang-ky");
  revalidatePath("/dashboard/doi-thi");
  revalidatePath("/dashboard/bien-nhan");
}

export async function createRegistrationAction(formData: FormData) {
  const user = await requireUser();
  const type = String(formData.get("type")) as "INDIVIDUAL" | "TEAM";
  const teamName = String(formData.get("teamName") ?? "");
  try {
    await createRegistrationDraft({ userId: user.id, type, teamName });
    revalidateRegistrationPaths();
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Không tạo được hồ sơ." };
  }
}

export async function saveProfileAction(formData: FormData) {
  const user = await requireUser();
  try {
    const institutionMode = String(formData.get("institutionMode") ?? "catalog");
    const profile = await saveProfile({
      userId: user.id,
      data: {
        fullName: String(formData.get("fullName") ?? ""),
        phoneNumber: String(formData.get("phoneNumber") ?? ""),
        institution: String(formData.get("institution") ?? ""),
        institutionId: institutionMode === "catalog" ? String(formData.get("institutionId") ?? "") || null : null,
        customInstitutionName:
          institutionMode === "custom" ? String(formData.get("customInstitutionName") ?? "") || null : null,
        facultyOrDepartment: String(formData.get("facultyOrDepartment") ?? ""),
        major: String(formData.get("major") ?? ""),
        studentId: String(formData.get("studentId") ?? ""),
        academicYear: String(formData.get("academicYear") ?? ""),
        provinceOrCity: String(formData.get("provinceOrCity") ?? ""),
        shortBio: String(formData.get("shortBio") ?? ""),
      },
    });
    revalidatePath("/dashboard/ho-so");
    return { ok: true as const, savedAt: profile.updatedAt.toISOString() };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không lưu được.",
    };
  }
}

export async function confirmInstitutionAction(formData: FormData) {
  const user = await requireUser();
  try {
    const mode = String(formData.get("institutionMode") ?? "catalog");
    await confirmParticipantInstitution({
      userId: user.id,
      institutionId: mode === "catalog" ? String(formData.get("institutionId") ?? "") || null : null,
      customInstitutionName: mode === "custom" ? String(formData.get("customInstitutionName") ?? "") : null,
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/ho-so");
    revalidatePath("/admin");
    return { ok: true as const, message: "Đã ghi nhận trường/đơn vị. Bạn vẫn tiếp tục được các bước thi." };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Không lưu được trường." };
  }
}

export async function updateTeamNameAction(formData: FormData) {
  const user = await requireUser();
  try {
    await updateTeamName({
      actorUserId: user.id,
      teamName: String(formData.get("teamName") ?? ""),
    });
    revalidateRegistrationPaths();
    return { ok: true as const, message: "Đã lưu tên đội." };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không lưu được tên đội.",
    };
  }
}

export async function inviteMemberAction(formData: FormData) {
  const user = await requireUser();
  try {
    await inviteTeamMember({ actorUserId: user.id, email: String(formData.get("email") ?? "") });
    revalidateRegistrationPaths();
    revalidatePath("/dashboard/thong-bao");
    return { ok: true, message: "Đã gửi lời mời trong hệ thống." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không tạo được lời mời." };
  }
}

export async function acceptTeamInvitationAction(formData: FormData) {
  const user = await requireUser();
  try {
    const result = await acceptTeamInvitation({
      userId: user.id,
      invitationId: String(formData.get("invitationId") ?? ""),
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/doi-thi");
    revalidatePath("/dashboard/dang-ky");
    revalidatePath("/dashboard/thong-bao");
    return { ok: true, message: `Đã tham gia đội ${result.teamName}.` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không chấp nhận được lời mời." };
  }
}

export async function declineTeamInvitationAction(formData: FormData) {
  const user = await requireUser();
  try {
    const result = await declineTeamInvitation({
      userId: user.id,
      invitationId: String(formData.get("invitationId") ?? ""),
    });
    revalidatePath("/dashboard/doi-thi");
    revalidatePath("/dashboard/thong-bao");
    return { ok: true, message: `Đã từ chối lời mời vào đội ${result.teamName}.` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không từ chối được lời mời." };
  }
}

export async function submitRegistrationAction(formData: FormData) {
  const user = await requireUser();
  try {
    const result = await submitRegistration({
      userId: user.id,
      consents: {
        consentToRules: formData.get("consentToRules") === "on",
        consentToDataProcessing: formData.get("consentToDataProcessing") === "on",
        consentToPublicFinalistProfile: formData.get("consentToPublicFinalistProfile") === "on",
      },
      idempotencyKey: String(formData.get("idempotencyKey") || nanoid()),
    });
    revalidateRegistrationPaths();
    return result;
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Nộp hồ sơ thất bại." };
  }
}

export async function autosaveAuditionAction(formData: FormData) {
  const user = await requireUser();
  try {
    const result = await autosaveAudition({
      userId: user.id,
      data: parseAuditionFormData(formData),
    });
    return { ok: true as const, savedAt: new Date().toISOString(), skipped: result.skipped };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Không lưu được bài nháp.",
    };
  }
}

export async function submitAuditionAction(formData: FormData) {
  const user = await requireUser();
  try {
    const draft = parseAuditionFormData(formData);
    const result = await submitAudition({
      userId: user.id,
      idempotencyKey: String(formData.get("idempotencyKey") || nanoid()),
      draft,
    });
    if (result.ok) {
      revalidateAuditionPaths();
    }
    return result;
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Nộp bài thất bại." };
  }
}
