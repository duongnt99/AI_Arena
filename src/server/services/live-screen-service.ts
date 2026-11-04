import { Prisma, type Role, type ScreenShareStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings } from "@/config/competition-settings";
import {
  assertCanPublishLiveScreen,
  assertRegistrationBelongsToContestSession,
  chooseAvailableScreenSlot,
  headToHeadRegistrationIds,
  isLiveScreenMatchStatus,
  isRegistrationEligibleToPublish,
  isRegistrationVisibleToLiveViewer,
  type ContestSessionParticipantRef,
} from "@/server/domain/live-screen";
import type { Role as AppRole } from "@/server/domain/permissions";
import { resolvePitchRegistrationId } from "@/server/domain/group-ranking-screen-focus";
import { assertLiveScreenMonitorAccess } from "@/server/domain/live-screen-monitor-access";
import { participantLiveProblemFallback } from "@/server/domain/public-event-match";
import { getProductionSubmissionEvidenceUrl } from "@/server/services/competition-service";

const ACTIVE_STATUSES: ScreenShareStatus[] = ["CONNECTING", "ACTIVE", "RECONNECTING"];
const STALE_AFTER_MS = 30_000;

const contestSessionInclude = {
  competition: true,
  competitorA: { include: { registration: { select: { id: true } } } },
  competitorB: { include: { registration: { select: { id: true } } } },
  participants: {
    include: { finalist: { include: { registration: { select: { id: true } } } } },
    orderBy: { displayOrder: "asc" as const },
  },
  presentationParticipant: {
    include: { finalist: { include: { registration: { select: { id: true } } } } },
  },
} as const;

async function getContestSession(contestSessionId: string) {
  const match = await prisma.match.findUnique({
    where: { id: contestSessionId },
    include: contestSessionInclude,
  });
  if (!match) throw new Error("Không tìm thấy phiên thi.");
  return match;
}

type ContestSessionMatch = Awaited<ReturnType<typeof getContestSession>>;

function mapSessionParticipants(match: ContestSessionMatch): ContestSessionParticipantRef[] {
  return match.participants.map((participant) => ({
    matchParticipantId: participant.id,
    finalistId: participant.finalistId,
    registrationId: participant.finalist.registration.id,
    displayOrder: participant.displayOrder,
    status: participant.status,
    screenShareEmergencyHidden: participant.screenShareEmergencyHidden,
  }));
}

function registrationIdsForMatch(match: ContestSessionMatch) {
  return activeRegistrationIdsForMatch(match);
}

function activeRegistrationIdsForMatch(match: ContestSessionMatch) {
  const h2h = headToHeadRegistrationIds(
    match.competitorA?.registration.id,
    match.competitorB?.registration.id,
  );
  const participants = mapSessionParticipants(match);
  if (match.format === "GROUP_RANKING") {
    return participants.filter((p) => p.status === "ACTIVE").map((p) => p.registrationId);
  }
  return h2h;
}

function sessionParticipantContext(match: ContestSessionMatch) {
  const participants = mapSessionParticipants(match);
  const h2h = headToHeadRegistrationIds(
    match.competitorA?.registration.id,
    match.competitorB?.registration.id,
  );
  return { participants, headToHeadRegistrationIds: h2h };
}

function assertRegistrationAllowedForMatch(match: ContestSessionMatch, registrationId: string, mode: "publish" | "view") {
  const ctx = sessionParticipantContext(match);
  const allowed =
    mode === "publish"
      ? isRegistrationEligibleToPublish({
          format: match.format,
          registrationId,
          participants: ctx.participants,
          headToHeadRegistrationIds: ctx.headToHeadRegistrationIds,
        })
      : isRegistrationVisibleToLiveViewer({
          format: match.format,
          registrationId,
          participants: ctx.participants,
          headToHeadRegistrationIds: ctx.headToHeadRegistrationIds,
        });
  if (!allowed) {
    if (mode === "view") {
      throw new Error("Luồng màn hình không khả dụng cho hồ sơ này.");
    }
    throw new Error("Bạn không thuộc đội hoặc hồ sơ dự thi này.");
  }
}

async function findCompetitorRegistration(match: ContestSessionMatch, userId: string) {
  return prisma.registration.findFirst({
    where: {
      id: { in: registrationIdsForMatch(match) },
      deletedAt: null,
      OR: [
        { type: "INDIVIDUAL", ownerUserId: userId },
        {
          type: "TEAM",
          team: {
            deletedAt: null,
            OR: [
              { leaderUserId: userId },
              { members: { some: { userId, status: "ACCEPTED" } } },
            ],
          },
        },
      ],
    },
    include: { team: true, owner: { include: { profile: true } } },
  });
}

function registrationDisplayName(registration: NonNullable<Awaited<ReturnType<typeof findCompetitorRegistration>>>) {
  return registration.team?.teamName
    || registration.owner.profile?.fullName
    || registration.owner.name
    || registration.owner.email;
}

const overlayCompetitorInclude = {
  registration: {
    include: {
      owner: { include: { profile: true } },
      team: {
        include: {
          members: {
            where: { status: "ACCEPTED" as const },
            include: { user: { include: { profile: true } } },
            orderBy: { createdAt: "asc" as const },
          },
        },
      },
    },
  },
} as const;

function participantName(user: { name: string | null; email: string; profile: { fullName: string } | null }) {
  return user.profile?.fullName || user.name || user.email;
}

export type MatchScreenSide = {
  side: "A" | "B";
  registrationId: string;
  competitorName: string;
  preferredParticipantId: string;
  preferredParticipantName: string;
};

export type GroupRankingScreenParticipant = {
  matchParticipantId: string;
  registrationId: string;
  finalistId: string;
  competitorName: string;
  displayOrder: number;
  preferredParticipantId: string;
  preferredParticipantName: string;
  emergencyHidden: boolean;
};

export type CurrentMatchLiveScreenContext =
  | {
      format: "HEAD_TO_HEAD";
      contestSessionId: string;
      sides: [MatchScreenSide, MatchScreenSide];
      presentationParticipantId: null;
    }
  | {
      format: "GROUP_RANKING";
      contestSessionId: string;
      participants: GroupRankingScreenParticipant[];
      presentationParticipantId: string | null;
      focusRegistrationId: string | null;
      venueScreenThumbnailsEnabled: boolean;
    };

type RegistrationWithMembers = {
  id: string;
  team: {
    leaderUserId: string;
    members: Array<{ userId: string; user: { id: string; name: string | null; email: string; profile: { fullName: string } | null } }>;
  } | null;
  owner: { id: string; name: string | null; email: string; profile: { fullName: string } | null };
};

function preferredPublisherForRegistration(registration: RegistrationWithMembers) {
  const preferredParticipant = registration.team
    ? registration.team.members.find((member) => member.userId === registration.team?.leaderUserId)?.user
      ?? registration.team.members[0]?.user
      ?? registration.owner
    : registration.owner;
  return {
    preferredParticipantId: preferredParticipant.id,
    preferredParticipantName: participantName(preferredParticipant),
  };
}

function sideFromCompetitor(
  label: "A" | "B",
  competitor: { displayName: string; registration: RegistrationWithMembers },
): MatchScreenSide {
  const preferred = preferredPublisherForRegistration(competitor.registration);
  return {
    side: label,
    registrationId: competitor.registration.id,
    competitorName: competitor.displayName,
    ...preferred,
  };
}

export async function getCurrentMatchLiveScreenContext(): Promise<CurrentMatchLiveScreenContext | null> {
  const competition = await prisma.competition.findFirst({
    where: { isRehearsal: false, deletedAt: null },
    orderBy: { createdAt: "asc" },
  });
  if (!competition) return null;
  const settings = parseCompetitionSettings(competition.settings);
  const currentMatchId = settings.currentMatchId;
  if (!currentMatchId) return null;
  const match = await prisma.match.findFirst({
    where: { id: currentMatchId, competitionId: competition.id },
    include: {
      competitorA: { include: overlayCompetitorInclude },
      competitorB: { include: overlayCompetitorInclude },
      participants: {
        where: { status: "ACTIVE" },
        include: {
          finalist: { include: overlayCompetitorInclude },
        },
        orderBy: { displayOrder: "asc" },
      },
      presentationParticipant: {
        include: { finalist: { include: { registration: { select: { id: true } } } } },
      },
    },
  });
  if (!match) return null;

  if (match.format === "GROUP_RANKING") {
    const participants: GroupRankingScreenParticipant[] = match.participants
      .filter((participant) => !participant.screenShareEmergencyHidden)
      .map((participant) => {
        const registration = participant.finalist.registration;
        const preferred = preferredPublisherForRegistration(registration);
        return {
          matchParticipantId: participant.id,
          registrationId: registration.id,
          finalistId: participant.finalistId,
          competitorName: participant.finalist.displayName,
          displayOrder: participant.displayOrder,
          ...preferred,
          emergencyHidden: participant.screenShareEmergencyHidden,
        };
      });
    const focusRegistrationId = resolvePitchRegistrationId(
      participants.map((participant) => ({
        matchParticipantId: participant.matchParticipantId,
        registrationId: participant.registrationId,
        emergencyHidden: participant.emergencyHidden,
        status: "ACTIVE",
      })),
      match.presentationParticipantId,
    );
    return {
      format: "GROUP_RANKING",
      contestSessionId: match.id,
      participants,
      presentationParticipantId: match.presentationParticipantId,
      focusRegistrationId,
      venueScreenThumbnailsEnabled: settings.venueScreenThumbnailsEnabled,
    };
  }

  if (!match.competitorA || !match.competitorB) return null;
  return {
    format: "HEAD_TO_HEAD",
    contestSessionId: match.id,
    sides: [sideFromCompetitor("A", match.competitorA), sideFromCompetitor("B", match.competitorB)],
    presentationParticipantId: null,
  };
}

export async function getCurrentMatchDualScreenContext() {
  const context = await getCurrentMatchLiveScreenContext();
  if (!context || context.format !== "HEAD_TO_HEAD") return null;
  return { contestSessionId: context.contestSessionId, sides: context.sides };
}

export async function getParticipantRehearsalLiveScreenContext(userId: string, competitionId: string) {
  const submissionEvidenceUrl = await getProductionSubmissionEvidenceUrl();
  const competition = await prisma.competition.findFirst({
    where: { id: competitionId, isRehearsal: true, deletedAt: null },
  });
  if (!competition) return null;
  const settings = parseCompetitionSettings(competition.settings);
  if (!settings.currentMatchId) return null;
  const match = await getContestSession(settings.currentMatchId);
  if (match.competitionId !== competition.id) return null;
  const registration = await findCompetitorRegistration(match, userId);
  if (!registration) return null;
  return {
    contestSessionId: match.id,
    matchCode: match.code,
    matchStatus: match.status,
    registrationId: registration.id,
    competitorName: registrationDisplayName(registration),
    registrationType: registration.type,
    problem: participantLiveProblemFallback(match),
    canShare: isLiveScreenMatchStatus(match.status),
    submissionEvidenceUrl,
  };
}

export async function getMatchLiveScreenContextForCompetition(competitionId: string) {
  const competition = await prisma.competition.findFirst({
    where: { id: competitionId, isRehearsal: true, deletedAt: null },
  });
  if (!competition) return null;
  const settings = parseCompetitionSettings(competition.settings);
  const currentMatchId = settings.currentMatchId;
  if (!currentMatchId) return null;
  const match = await prisma.match.findFirst({
    where: { id: currentMatchId, competitionId: competition.id },
    include: {
      competitorA: { include: overlayCompetitorInclude },
      competitorB: { include: overlayCompetitorInclude },
      participants: {
        where: { status: "ACTIVE" },
        include: { finalist: { include: overlayCompetitorInclude } },
        orderBy: { displayOrder: "asc" },
      },
      presentationParticipant: {
        include: { finalist: { include: { registration: { select: { id: true } } } } },
      },
    },
  });
  if (!match || match.format !== "GROUP_RANKING") return null;
  const participants: GroupRankingScreenParticipant[] = match.participants
    .filter((participant) => !participant.screenShareEmergencyHidden)
    .map((participant) => {
      const registration = participant.finalist.registration;
      const preferred = preferredPublisherForRegistration(registration);
      return {
        matchParticipantId: participant.id,
        registrationId: registration.id,
        finalistId: participant.finalistId,
        competitorName: participant.finalist.displayName,
        displayOrder: participant.displayOrder,
        ...preferred,
        emergencyHidden: participant.screenShareEmergencyHidden,
      };
    });
  const focusRegistrationId = resolvePitchRegistrationId(
    participants.map((participant) => ({
      matchParticipantId: participant.matchParticipantId,
      registrationId: participant.registrationId,
      emergencyHidden: participant.emergencyHidden,
      status: "ACTIVE",
    })),
    match.presentationParticipantId,
  );
  return {
    format: "GROUP_RANKING" as const,
    contestSessionId: match.id,
    participants,
    presentationParticipantId: match.presentationParticipantId,
    focusRegistrationId,
    venueScreenThumbnailsEnabled: settings.venueScreenThumbnailsEnabled,
  };
}

export async function getParticipantLiveScreenContext(userId: string) {
  const submissionEvidenceUrl = await getProductionSubmissionEvidenceUrl();
  const competitions = await prisma.competition.findMany({
    where: { isRehearsal: false, deletedAt: null },
    orderBy: { createdAt: "desc" },
  });
  for (const competition of competitions) {
    const settings = parseCompetitionSettings(competition.settings);
    if (!settings.currentMatchId) continue;
    const match = await getContestSession(settings.currentMatchId);
    if (match.competitionId !== competition.id) continue;
    const registration = await findCompetitorRegistration(match, userId);
    if (!registration) continue;
    return {
      contestSessionId: match.id,
      matchCode: match.code,
      matchStatus: match.status,
      registrationId: registration.id,
      competitorName: registrationDisplayName(registration),
      registrationType: registration.type,
      problem: participantLiveProblemFallback(match),
      canShare: isLiveScreenMatchStatus(match.status),
      submissionEvidenceUrl,
    };
  }
  return null;
}

export async function validatePublisherAccess(params: {
  userId: string;
  contestSessionId: string;
  requestedParticipantId?: string;
}) {
  const match = await getContestSession(params.contestSessionId);
  const settings = parseCompetitionSettings(match.competition.settings);
  const registration = await findCompetitorRegistration(match, params.userId);
  assertCanPublishLiveScreen({
    authenticatedUserId: params.userId,
    requestedParticipantId: params.requestedParticipantId,
    isEligibleCompetitor: Boolean(registration),
    isCurrentContestSession: settings.currentMatchId === match.id,
    matchStatus: match.status,
  });
  if (!registration) {
    throw new Error("Bạn không thuộc đội hoặc hồ sơ dự thi này.");
  }
  assertRegistrationAllowedForMatch(match, registration.id, "publish");
  return { match, registration };
}

export async function validateViewerAccess(params: {
  roles: AppRole[];
  userId: string;
  contestSessionId: string;
  registrationId: string;
}) {
  await assertLiveScreenMonitorAccess({
    userId: params.userId,
    roles: params.roles,
    contestSessionId: params.contestSessionId,
  });
  const match = await getContestSession(params.contestSessionId);
  const registration = await prisma.registration.findFirst({
    where: {
      OR: [
        { id: params.registrationId },
        { teamId: params.registrationId },
      ],
    },
    include: { team: true, owner: { include: { profile: true } } },
  });
  if (!registration) throw new Error("Không tìm thấy hồ sơ dự thi.");
  assertRegistrationBelongsToContestSession({
    requestedRegistrationId: registration.id,
    competitorRegistrationIds: registrationIdsForMatch(match),
  });
  assertRegistrationAllowedForMatch(match, registration.id, "view");
  return { match, registration, competitorName: registrationDisplayName(registration) };
}

export async function acquirePublisherSlot(params: {
  userId: string;
  contestSessionId: string;
  connectionId: string;
  resumeSessionId?: string;
}) {
  const { match, registration } = await validatePublisherAccess({
    userId: params.userId,
    contestSessionId: params.contestSessionId,
  });
  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_AFTER_MS);
  const session = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${match.id}), hashtext(${registration.id}))`;
      await tx.screenShareSession.updateMany({
        where: {
          contestSessionId: match.id,
          registrationId: registration.id,
          endedAt: null,
          lastSeenAt: { lt: staleBefore },
        },
        data: { status: "DISCONNECTED", endedAt: now },
      });

      if (params.resumeSessionId) {
        const resumable = await tx.screenShareSession.findFirst({
          where: {
            id: params.resumeSessionId,
            contestSessionId: match.id,
            registrationId: registration.id,
            participantId: params.userId,
            endedAt: null,
            status: { in: ACTIVE_STATUSES },
          },
        });
        if (resumable) {
          return tx.screenShareSession.update({
            where: { id: resumable.id },
            data: { connectionId: params.connectionId, status: "CONNECTING", lastSeenAt: now },
          });
        }
      }

      const existing = await tx.screenShareSession.findFirst({
        where: {
          contestSessionId: match.id,
          registrationId: registration.id,
          participantId: params.userId,
          endedAt: null,
          status: { in: ACTIVE_STATUSES },
        },
      });
      if (existing) {
        return tx.screenShareSession.update({
          where: { id: existing.id },
          data: { connectionId: params.connectionId, status: "CONNECTING", lastSeenAt: now },
        });
      }

      const active = await tx.screenShareSession.findMany({
        where: {
          contestSessionId: match.id,
          registrationId: registration.id,
          endedAt: null,
          status: { in: ACTIVE_STATUSES },
        },
        select: { slot: true },
      });
      const slot = chooseAvailableScreenSlot(active.map((item) => item.slot));
      return tx.screenShareSession.create({
        data: {
          contestSessionId: match.id,
          competitionId: match.competitionId,
          registrationId: registration.id,
          teamId: registration.teamId,
          participantId: params.userId,
          slot,
          connectionId: params.connectionId,
          status: "CONNECTING",
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  const participant = await prisma.user.findUnique({
    where: { id: params.userId },
    include: { profile: true },
  });
  return {
    ...session,
    participantName: participant?.profile?.fullName || participant?.name || participant?.email || "Thành viên",
  };
}

export async function setPublisherStatus(sessionId: string, connectionId: string, status: ScreenShareStatus) {
  return prisma.screenShareSession.updateMany({
    where: { id: sessionId, connectionId, endedAt: null },
    data: { status, lastSeenAt: new Date() },
  });
}

export async function touchPublisherSession(sessionId: string, connectionId: string) {
  return prisma.screenShareSession.updateMany({
    where: { id: sessionId, connectionId, endedAt: null },
    data: { lastSeenAt: new Date() },
  });
}

export async function endPublisherSession(
  sessionId: string,
  connectionId: string,
  status: Extract<ScreenShareStatus, "STOPPED" | "DISCONNECTED">,
) {
  return prisma.screenShareSession.updateMany({
    where: { id: sessionId, connectionId, endedAt: null },
    data: { status, endedAt: new Date(), lastSeenAt: new Date() },
  });
}

export async function validateMonitorViewerAccess(params: {
  roles: AppRole[];
  userId: string;
  contestSessionId: string;
}) {
  await assertLiveScreenMonitorAccess({
    userId: params.userId,
    roles: params.roles,
    contestSessionId: params.contestSessionId,
  });
  const match = await getContestSession(params.contestSessionId);
  return { match };
}

export async function listLivePublisherSessions(contestSessionId: string, registrationId: string) {
  const match = await getContestSession(contestSessionId);
  assertRegistrationAllowedForMatch(match, registrationId, "view");
  const staleBefore = new Date(Date.now() - STALE_AFTER_MS);
  await prisma.screenShareSession.updateMany({
    where: { contestSessionId, registrationId, endedAt: null, lastSeenAt: { lt: staleBefore } },
    data: { status: "DISCONNECTED", endedAt: new Date() },
  });
  return prisma.screenShareSession.findMany({
    where: { contestSessionId, registrationId, endedAt: null, status: { in: ACTIVE_STATUSES } },
    include: { participant: { include: { profile: true } } },
    orderBy: { slot: "asc" },
  });
}

export async function listLivePublisherSessionsForMonitor(contestSessionId: string) {
  const match = await getContestSession(contestSessionId);
  const registrationIds = activeRegistrationIdsForMatch(match);
  if (registrationIds.length === 0) return [];
  const staleBefore = new Date(Date.now() - STALE_AFTER_MS);
  await prisma.screenShareSession.updateMany({
    where: {
      contestSessionId,
      registrationId: { in: registrationIds },
      endedAt: null,
      lastSeenAt: { lt: staleBefore },
    },
    data: { status: "DISCONNECTED", endedAt: new Date() },
  });
  return prisma.screenShareSession.findMany({
    where: {
      contestSessionId,
      registrationId: { in: registrationIds },
      endedAt: null,
      status: { in: ACTIVE_STATUSES },
    },
    include: { participant: { include: { profile: true } } },
    orderBy: [{ registrationId: "asc" }, { slot: "asc" }],
  });
}

export function databaseRolesToAppRoles(roles: Role[]): AppRole[] {
  return roles as AppRole[];
}
