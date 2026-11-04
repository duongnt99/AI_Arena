import type { PublicAchievement, PublicTeamCardStatus } from "@/server/domain/public-finals-arena";
import type {
  ArenaCriterionAverage,
  ArenaRoundHistoryEntry,
  ArenaVisibility,
} from "@/server/domain/finals-arena-enrichment";

export type PublicArenaTimer = {
  kind: string;
  status: string;
  remainingSeconds: number | null;
};

export type PublicArenaParticipant = {
  finalistId: string;
  matchParticipantId: string;
  teamNumber: number;
  name: string;
  university: string | null;
  cardStatus: PublicTeamCardStatus;
  achievements: PublicAchievement[];
  aggregateScore: string | null;
  tieBreakScore: string | null;
  sessionMatchId: string;
  isActiveInSession: boolean;
  memberNames: string[];
  roundHistory: ArenaRoundHistoryEntry[];
  criterionBreakdown: ArenaCriterionAverage[];
  tieBreakCriterionLabel: string;
};

export type PublicArenaSession = {
  id: string;
  code: string;
  roundOrder: number;
  roundLabel: string;
  qualificationCount: number;
  matchStatus: string;
  resultPublished: boolean;
  timers: PublicArenaTimer[];
  presentationTeamName: string | null;
  activeParticipants: PublicArenaParticipant[];
  honouredParticipants: PublicArenaParticipant[];
};

export type PublicLegacyBracketMatch = {
  id: string;
  code: string;
  status: string;
  competitorA: string | null;
  competitorB: string | null;
  winner: string | null;
};

export type PublicFinalsArenaPayload = {
  enabled: boolean;
  updatedAt: string;
  mode: "GROUP_RANKING" | "HEAD_TO_HEAD";
  visibility: ArenaVisibility;
  publicScoresEnabled: boolean;
  livestream: {
    enabled: boolean;
    url: string;
    status: string;
  } | null;
  currentMatchId: string | null;
  currentSessionId: string | null;
  sessions: PublicArenaSession[];
  legacyRounds: Array<{
    id: string;
    name: string;
    matches: PublicLegacyBracketMatch[];
  }>;
};
