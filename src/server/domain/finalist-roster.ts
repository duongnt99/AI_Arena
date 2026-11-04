import { z } from "zod";

/** Overlay stored in FinalistPublicProfile.membersJson — keyed by teamMemberId. */
export const publicFinalistMemberOverlaySchema = z.object({
  teamMemberId: z.string().min(1).max(64),
  photoAssetId: z.string().cuid().nullable().optional(),
  published: z.boolean(),
  photoPublished: z.boolean(),
});

export type PublicFinalistMemberOverlay = z.infer<typeof publicFinalistMemberOverlaySchema>;

export type FinalistRosterMember = {
  teamMemberId: string;
  displayName: string;
  roleLabel: string;
  isLeader: boolean;
};

const legacyMemberSchema = z.object({
  id: z.string().optional(),
  teamMemberId: z.string().optional(),
  photoAssetId: z.string().cuid().nullable().optional(),
  published: z.boolean().optional(),
  photoPublished: z.boolean().optional(),
});

export function parsePublicFinalistMemberOverlays(json: unknown): PublicFinalistMemberOverlay[] {
  if (!Array.isArray(json)) return [];
  const overlays: PublicFinalistMemberOverlay[] = [];
  for (const item of json) {
    const direct = publicFinalistMemberOverlaySchema.safeParse(item);
    if (direct.success) {
      overlays.push(direct.data);
      continue;
    }
    const legacy = legacyMemberSchema.safeParse(item);
    if (!legacy.success) continue;
    const teamMemberId = legacy.data.teamMemberId ?? legacy.data.id;
    if (!teamMemberId || teamMemberId.startsWith("m-")) continue;
    overlays.push({
      teamMemberId,
      photoAssetId: legacy.data.photoAssetId ?? null,
      published: legacy.data.published ?? false,
      photoPublished: legacy.data.photoPublished ?? false,
    });
  }
  return overlays;
}

export function mergeRosterWithOverlays(
  roster: FinalistRosterMember[],
  overlays: PublicFinalistMemberOverlay[],
): Array<
  FinalistRosterMember & {
    photoAssetId: string | null;
    published: boolean;
    photoPublished: boolean;
  }
> {
  const byId = new Map(overlays.map((o) => [o.teamMemberId, o]));
  return roster.map((member) => {
    const overlay = byId.get(member.teamMemberId);
    return {
      ...member,
      photoAssetId: overlay?.photoAssetId ?? null,
      published: overlay?.published ?? false,
      photoPublished: overlay?.photoPublished ?? false,
    };
  });
}

export function rosterMemberRoleLabel(params: {
  roleLabel: string | null;
  isLeader: boolean;
}): string {
  if (params.roleLabel?.trim()) return params.roleLabel.trim();
  return params.isLeader ? "Nhóm trưởng" : "Thành viên";
}
