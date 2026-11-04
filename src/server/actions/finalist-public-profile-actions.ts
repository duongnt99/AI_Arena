"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { putObject } from "@/lib/storage";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  FINALIST_PUBLIC_IMAGE_MAX_BYTES,
  FINALIST_PUBLIC_IMAGE_MIME,
  finalistPublicProfileInputSchema,
  normalizeOptionalHttpsUrl,
  resolveVideoEmbed,
} from "@/server/domain/finalist-public-profile";
import { parsePublicFinalistMemberOverlays } from "@/server/domain/finalist-roster";
import {
  validateFinalistProfileSectionOrderInput,
  type FinalistProfileSectionId,
} from "@/server/domain/finalist-profile-section-order";
import { Prisma } from "@prisma/client";
import {
  getAdminFinalistPublicProfile,
  loadFinalistOfficialRoster,
  sanitizeMemberOverlaysForRoster,
} from "@/server/services/finalist-public-profile-service";

export type FinalistProfileAdminState = { ok: boolean; message: string };

function revalidateFinalistPublic(slug: string) {
  revalidatePath("/");
  revalidatePath("/finalists");
  revalidatePath(`/finalists/${slug}`);
  revalidatePath("/admin/finalists");
}

export async function saveFinalistPublicProfileAction(
  _prev: FinalistProfileAdminState,
  formData: FormData,
): Promise<FinalistProfileAdminState> {
  const user = await requirePermission("finalist:manage");
  const finalistId = String(formData.get("finalistId") ?? "");
  try {
    const { profile } = await getAdminFinalistPublicProfile(finalistId);
    const membersRaw = formData.get("membersJson");
    const roster = await loadFinalistOfficialRoster(finalistId);
    const parsedOverlays = parsePublicFinalistMemberOverlays(
      typeof membersRaw === "string" && membersRaw ? JSON.parse(membersRaw) : [],
    );
    const members = sanitizeMemberOverlaysForRoster(roster, parsedOverlays);

    const parsed = finalistPublicProfileInputSchema.parse({
      projectTitle: String(formData.get("projectTitle") ?? ""),
      projectDescription: String(formData.get("projectDescription") ?? ""),
      highlightsMarkdown: String(formData.get("highlightsMarkdown") ?? ""),
      videoUrl: String(formData.get("videoUrl") ?? ""),
      demoUrl: String(formData.get("demoUrl") ?? ""),
      members,
      showProjectTitle: formData.get("showProjectTitle") === "on",
      showDescription: formData.get("showDescription") === "on",
      showHighlights: formData.get("showHighlights") === "on",
      showVideo: formData.get("showVideo") === "on",
      showDemo: formData.get("showDemo") === "on",
      showMembers: formData.get("showMembers") === "on",
      teamImageAssetId: String(formData.get("teamImageAssetId") ?? "") || null,
    });

    const videoUrl = normalizeOptionalHttpsUrl(parsed.videoUrl ?? null);
    const demoUrl = normalizeOptionalHttpsUrl(parsed.demoUrl ?? null);

    const finalist = await prisma.finalist.findUniqueOrThrow({ where: { id: finalistId } });
    if (parsed.teamImageAssetId) {
      const okAsset = await prisma.fileAsset.findFirst({
        where: {
          id: parsed.teamImageAssetId,
          competitionId: finalist.competitionId,
          kind: "FINALIST_PUBLIC_IMAGE",
          deletedAt: null,
        },
      });
      if (!okAsset) throw new Error("Ảnh đại diện không hợp lệ.");
    }

    for (const member of parsed.members) {
      if (!member.photoAssetId) continue;
      const ok = await prisma.fileAsset.findFirst({
        where: {
          id: member.photoAssetId,
          competitionId: finalist.competitionId,
          kind: "FINALIST_PUBLIC_IMAGE",
          deletedAt: null,
        },
      });
      if (!ok) throw new Error(`Ảnh thành viên không hợp lệ (${member.teamMemberId}).`);
      if (member.photoPublished && !member.published) {
        throw new Error("Không thể công bố ảnh khi thành viên chưa được phép hiển thị.");
      }
    }

    await prisma.finalistPublicProfile.update({
      where: { id: profile.id },
      data: {
        projectTitle: parsed.projectTitle,
        projectDescription: parsed.projectDescription,
        highlightsMarkdown: parsed.highlightsMarkdown,
        videoUrl,
        demoUrl,
        membersJson: parsed.members,
        showProjectTitle: parsed.showProjectTitle,
        showDescription: parsed.showDescription,
        showHighlights: parsed.showHighlights,
        showVideo: parsed.showVideo,
        showDemo: parsed.showDemo,
        showMembers: parsed.showMembers,
        teamImageAssetId: parsed.teamImageAssetId,
      },
    });

    await writeAuditLog({
      actorUserId: user.id,
      competitionId: finalist.competitionId,
      action: "finalist.public_profile_update",
      entityType: "Finalist",
      entityId: finalistId,
      reason: "Cập nhật hồ sơ công khai finalist",
    });

    revalidateFinalistPublic(profile.slug);
    let message = "Đã lưu hồ sơ công khai.";
    if (videoUrl && parsed.showVideo && !resolveVideoEmbed(videoUrl)) {
      message +=
        " Lưu ý: link video không nhận dạng được (chỉ YouTube, Vimeo hoặc Google Drive) — trang public chỉ hiện nút Xem video.";
    }
    return { ok: true, message };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không lưu được hồ sơ." };
  }
}

export async function saveFinalistSectionOrderAction(
  finalistId: string,
  order: FinalistProfileSectionId[],
): Promise<FinalistProfileAdminState> {
  const user = await requirePermission("finalist:manage");
  try {
    const validated = validateFinalistProfileSectionOrderInput(order);
    const { profile, finalist } = await getAdminFinalistPublicProfile(finalistId);
    await prisma.finalistPublicProfile.update({
      where: { id: profile.id },
      data: { sectionOrderJson: validated },
    });
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: finalist.competitionId,
      action: "finalist.public_profile_section_order",
      entityType: "Finalist",
      entityId: finalistId,
      reason: `Cập nhật thứ tự section: ${validated.join(", ")}`,
    });
    revalidateFinalistPublic(profile.slug);
    return { ok: true, message: "Đã lưu thứ tự hiển thị." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không lưu được thứ tự." };
  }
}

export async function resetFinalistSectionOrderAction(finalistId: string): Promise<FinalistProfileAdminState> {
  const user = await requirePermission("finalist:manage");
  try {
    const { profile, finalist } = await getAdminFinalistPublicProfile(finalistId);
    await prisma.finalistPublicProfile.update({
      where: { id: profile.id },
      data: { sectionOrderJson: Prisma.DbNull },
    });
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: finalist.competitionId,
      action: "finalist.public_profile_section_order_reset",
      entityType: "Finalist",
      entityId: finalistId,
      reason: "Khôi phục thứ tự section mặc định",
    });
    revalidateFinalistPublic(profile.slug);
    return { ok: true, message: "Đã khôi phục thứ tự mặc định." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không khôi phục được." };
  }
}

export async function uploadFinalistPublicImageAction(
  _prev: FinalistProfileAdminState,
  formData: FormData,
): Promise<FinalistProfileAdminState & { assetId?: string }> {
  const user = await requirePermission("finalist:manage");
  const finalistId = String(formData.get("finalistId") ?? "");
  const teamMemberId = String(formData.get("teamMemberId") ?? "").trim();
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, message: "Chưa chọn file." };

  try {
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false, message: "Cuộc thi không khả dụng." };
    const finalist = await prisma.finalist.findUniqueOrThrow({ where: { id: finalistId } });
    if (finalist.competitionId !== competition.id) {
      return { ok: false, message: "Finalist không thuộc cuộc thi production." };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!FINALIST_PUBLIC_IMAGE_MIME.has(file.type)) {
      return { ok: false, message: "Chỉ chấp nhận JPEG, PNG hoặc WebP." };
    }
    if (buffer.length > FINALIST_PUBLIC_IMAGE_MAX_BYTES) {
      return { ok: false, message: "Ảnh tối đa 5MB." };
    }

    const stored = await putObject({
      body: buffer,
      contentType: file.type,
      filename: file.name,
      prefix: `finalist-public/${competition.id}/${finalistId}${teamMemberId ? `/${teamMemberId}` : ""}`,
      anonymousKey: true,
    });

    const asset = await prisma.fileAsset.create({
      data: {
        competitionId: competition.id,
        ownerUserId: user.id,
        bucket: stored.bucket,
        objectKey: stored.objectKey,
        originalFilename: file.name,
        contentType: file.type,
        sizeBytes: buffer.length,
        kind: "FINALIST_PUBLIC_IMAGE",
        visibility: "PUBLIC",
      },
    });

    return { ok: true, message: "Đã tải ảnh lên.", assetId: asset.id };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Upload thất bại." };
  }
}
