import { prisma } from "@/lib/db/prisma";
import { toContentSlug } from "@/lib/utils";
import { formatFinalistInstitutionPublic } from "@/lib/finalist-institution-display";
import { resolveFinalistProductVideo, type VideoEmbed } from "@/server/domain/finalist-public-profile";
import {
  resolveFinalistProfileSectionOrder,
  type FinalistProfileSectionId,
} from "@/server/domain/finalist-profile-section-order";
import {
  mergeRosterWithOverlays,
  parsePublicFinalistMemberOverlays,
  rosterMemberRoleLabel,
  type FinalistRosterMember,
  type PublicFinalistMemberOverlay,
} from "@/server/domain/finalist-roster";
import { listPublishedFinalists } from "@/server/services/finalist-service";

export type PublicFinalistProfileCard = {
  id: string;
  slug: string;
  seed: number | null;
  displayName: string;
  institutionDisplay: string;
  teamImageUrl: string | null;
};

export type PublicFinalistProfileMember = {
  teamMemberId: string;
  displayName: string;
  roleLabel: string;
  photoUrl: string | null;
};

export type PublicFinalistProfileDetail = PublicFinalistProfileCard & {
  projectTitle: string | null;
  projectDescription: string | null;
  highlightsMarkdown: string | null;
  productVideo: { watchUrl: string; embed: VideoEmbed | null } | null;
  demoUrl: string | null;
  members: PublicFinalistProfileMember[];
  sectionOrder: FinalistProfileSectionId[];
};

export type AdminFinalistMemberRow = FinalistRosterMember & {
  photoAssetId: string | null;
  published: boolean;
  photoPublished: boolean;
};

function teamImagePublicPath(assetId: string | null | undefined) {
  return assetId ? `/api/public/finalist-assets/${assetId}` : null;
}

export async function ensureFinalistPublicProfile(finalistId: string, displayName: string) {
  const existing = await prisma.finalistPublicProfile.findUnique({ where: { finalistId } });
  if (existing) return existing;

  const base = toContentSlug(displayName) || "team";
  let slug = base;
  let suffix = 2;
  while (await prisma.finalistPublicProfile.findUnique({ where: { slug } })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }

  return prisma.finalistPublicProfile.create({
    data: { finalistId, slug },
  });
}

export async function loadPublicFinalistShowcaseCards(params: {
  competitionId: string;
  finalistPublicationEnabled: boolean;
}): Promise<PublicFinalistProfileCard[]> {
  if (!params.finalistPublicationEnabled) return [];
  const finalists = await listPublishedFinalists(params.competitionId);
  for (const finalist of finalists) {
    await ensureFinalistPublicProfile(finalist.id, finalist.displayName);
  }
  const profiles = await prisma.finalistPublicProfile.findMany({
    where: { finalistId: { in: finalists.map((f) => f.id) } },
    include: { teamImageAsset: true },
  });
  const profileByFinalist = new Map(profiles.map((p) => [p.finalistId, p]));

  return finalists.map((item) => {
    const profile = profileByFinalist.get(item.id);
    const slug = profile?.slug ?? item.id;
    return {
      id: item.id,
      slug,
      seed: item.seed,
      displayName: item.displayName,
      institutionDisplay: formatFinalistInstitutionPublic(item.institutionPublic),
      teamImageUrl: teamImagePublicPath(profile?.teamImageAssetId),
    };
  });
}

export async function loadPublishedFinalistProfileBySlug(params: {
  slug: string;
  competitionId: string;
  finalistPublicationEnabled: boolean;
}): Promise<PublicFinalistProfileDetail | null> {
  if (!params.finalistPublicationEnabled) return null;

  const profile = await prisma.finalistPublicProfile.findUnique({
    where: { slug: params.slug },
    include: {
      finalist: true,
      teamImageAsset: true,
    },
  });
  if (!profile || profile.finalist.competitionId !== params.competitionId) return null;
  if (!profile.finalist.published) return null;

  const roster = await loadFinalistOfficialRoster(profile.finalistId);
  const merged = mergeRosterWithOverlays(roster, parsePublicFinalistMemberOverlays(profile.membersJson));
  const members = merged
    .filter((m) => m.published)
    .map((member) => ({
      teamMemberId: member.teamMemberId,
      displayName: member.displayName,
      roleLabel: member.roleLabel,
      photoUrl:
        member.photoPublished && member.photoAssetId ? teamImagePublicPath(member.photoAssetId) : null,
    }));

  return {
    id: profile.finalist.id,
    slug: profile.slug,
    seed: profile.finalist.seed,
    displayName: profile.finalist.displayName,
    institutionDisplay: formatFinalistInstitutionPublic(profile.finalist.institutionPublic),
    teamImageUrl: teamImagePublicPath(profile.teamImageAssetId),
    projectTitle: profile.showProjectTitle && profile.projectTitle.trim() ? profile.projectTitle.trim() : null,
    projectDescription:
      profile.showDescription && profile.projectDescription.trim() ? profile.projectDescription.trim() : null,
    highlightsMarkdown:
      profile.showHighlights && profile.highlightsMarkdown.trim() ? profile.highlightsMarkdown.trim() : null,
    productVideo:
      profile.showVideo && profile.videoUrl
        ? resolveFinalistProductVideo(profile.videoUrl)
        : null,
    demoUrl: profile.showDemo && profile.demoUrl ? profile.demoUrl : null,
    members: profile.showMembers ? members : [],
    sectionOrder: resolveFinalistProfileSectionOrder(profile.sectionOrderJson),
  };
}

export async function isFinalistPublicAssetPublished(
  assetId: string,
  params: { competitionId: string; finalistPublicationEnabled: boolean },
): Promise<boolean> {
  if (!params.finalistPublicationEnabled) return false;
  const asset = await prisma.fileAsset.findFirst({
    where: {
      id: assetId,
      competitionId: params.competitionId,
      deletedAt: null,
      kind: "FINALIST_PUBLIC_IMAGE",
      visibility: "PUBLIC",
    },
  });
  if (!asset) return false;

  const teamUse = await prisma.finalistPublicProfile.findFirst({
    where: {
      teamImageAssetId: assetId,
      finalist: { published: true, competitionId: params.competitionId },
    },
  });
  if (teamUse) return true;

  const profiles = await prisma.finalistPublicProfile.findMany({
    where: { finalist: { published: true, competitionId: params.competitionId } },
    select: { membersJson: true },
  });
  for (const profile of profiles) {
    const members = parsePublicFinalistMemberOverlays(profile.membersJson);
    if (members.some((m) => m.published && m.photoPublished && m.photoAssetId === assetId)) return true;
  }
  return false;
}

export async function getAdminFinalistPublicProfile(finalistId: string) {
  const finalist = await prisma.finalist.findUniqueOrThrow({
    where: { id: finalistId },
    include: { publicProfile: true },
  });
  const profile =
    finalist.publicProfile ?? (await ensureFinalistPublicProfile(finalist.id, finalist.displayName));
  return { finalist, profile };
}

function displayUserName(user: {
  name: string | null;
  profile: { fullName: string | null } | null;
}): string {
  return user.profile?.fullName?.trim() || user.name?.trim() || "Thành viên";
}

export async function loadFinalistOfficialRoster(finalistId: string): Promise<FinalistRosterMember[]> {
  const finalist = await prisma.finalist.findUniqueOrThrow({
    where: { id: finalistId },
    include: {
      registration: {
        include: {
          owner: { include: { profile: true } },
          team: {
            include: {
              members: {
                where: { status: "ACCEPTED" },
                include: { user: { include: { profile: true } } },
              },
            },
          },
        },
      },
    },
  });

  const registration = finalist.registration;
  const team = registration.team;

  if (registration.type === "TEAM" && team) {
    const leaderId = team.leaderUserId;
    const sorted = [...team.members].sort((a, b) => {
      if (a.userId === leaderId) return -1;
      if (b.userId === leaderId) return 1;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
    let roster: FinalistRosterMember[] = sorted.map((member) => ({
      teamMemberId: member.id,
      displayName: displayUserName(member.user),
      roleLabel: rosterMemberRoleLabel({
        roleLabel: member.roleLabel,
        isLeader: member.userId === leaderId,
      }),
      isLeader: member.userId === leaderId,
    }));

    const ownerId = registration.ownerUserId;
    const ownerOnRoster = sorted.some((m) => m.userId === ownerId);
    if (!ownerOnRoster) {
      const ownerMember = team.members.find((m) => m.userId === ownerId);
      const ownerRow: FinalistRosterMember = {
        teamMemberId: ownerMember?.id ?? `owner:${ownerId}`,
        displayName: displayUserName(registration.owner),
        roleLabel: rosterMemberRoleLabel({
          roleLabel: ownerMember?.roleLabel ?? null,
          isLeader: leaderId === ownerId,
        }),
        isLeader: leaderId === ownerId,
      };
      roster = [ownerRow, ...roster];
    }
    return roster;
  }

  const owner = registration.owner;
  return [
    {
      teamMemberId: `owner:${owner.id}`,
      displayName: displayUserName(owner),
      roleLabel: "Thí sinh",
      isLeader: true,
    },
  ];
}

export async function loadAdminFinalistMemberRows(finalistId: string): Promise<AdminFinalistMemberRow[]> {
  const { profile } = await getAdminFinalistPublicProfile(finalistId);
  const roster = await loadFinalistOfficialRoster(finalistId);
  return mergeRosterWithOverlays(roster, parsePublicFinalistMemberOverlays(profile.membersJson));
}

export function sanitizeMemberOverlaysForRoster(
  roster: FinalistRosterMember[],
  overlays: PublicFinalistMemberOverlay[],
): PublicFinalistMemberOverlay[] {
  const allowed = new Set(roster.map((m) => m.teamMemberId));
  return overlays.filter((o) => allowed.has(o.teamMemberId));
}

export async function isFinalistPublicAssetForAdminPreview(
  assetId: string,
  finalistId: string,
): Promise<boolean> {
  const { finalist, profile } = await getAdminFinalistPublicProfile(finalistId);
  const asset = await prisma.fileAsset.findFirst({
    where: {
      id: assetId,
      competitionId: finalist.competitionId,
      kind: "FINALIST_PUBLIC_IMAGE",
      deletedAt: null,
    },
  });
  if (!asset) return false;
  if (profile.teamImageAssetId === assetId) return true;
  const overlays = parsePublicFinalistMemberOverlays(profile.membersJson);
  return overlays.some((m) => m.photoAssetId === assetId);
}
