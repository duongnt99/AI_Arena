export type FinalsRehearsalCredential = {
  label: string;
  role: "PARTICIPANT" | "JUDGE";
  email: string;
  password: string;
  teamCode?: string;
};

export type FinalsRehearsalManifest = {
  version: 1;
  competitionId: string;
  userIds: string[];
  teamIds: string[];
  registrationIds: string[];
  finalistIds: string[];
  matchIds: string[];
  roundIds: string[];
  rubricIds: string[];
  credentials: FinalsRehearsalCredential[];
};

export type FinalsRehearsalCleanupCounts = {
  users: number;
  teams: number;
  registrations: number;
  finalists: number;
  matches: number;
  matchParticipants: number;
  judgeScores: number;
  judgeAssignments: number;
  screenShareSessions: number;
  rubrics: number;
  rounds: number;
};
