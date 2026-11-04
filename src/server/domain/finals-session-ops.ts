import type { MatchSessionResultStatus, MatchStatus } from "@prisma/client";

export type OperationalPhase = "READY" | "SPRINT" | "PITCH" | "JUDGING" | "LOCKED" | "OTHER";

export type ResultPhase = "OPEN" | "NEEDS_VERDICT" | "FINALIZED" | "PUBLISHED";

export function deriveOperationalPhase(status: MatchStatus): OperationalPhase {
  if (status === "READY" || status === "SCHEDULED") return "READY";
  if (status === "SPRINT") return "SPRINT";
  if (status === "PITCH") return "PITCH";
  if (status === "SCORING" || status === "VERDICT" || status === "TIE_REVIEW" || status === "NEEDS_VERDICT") {
    return "JUDGING";
  }
  if (status === "LOCKED" || status === "COMPLETED") return "LOCKED";
  return "OTHER";
}

export function deriveResultPhase(resultStatus: MatchSessionResultStatus): ResultPhase {
  if (resultStatus === "PUBLISHED") return "PUBLISHED";
  if (resultStatus === "FINALIZED") return "FINALIZED";
  if (resultStatus === "NEEDS_VERDICT") return "NEEDS_VERDICT";
  return "OPEN";
}

export function canPublishSessionResult(resultStatus: MatchSessionResultStatus): boolean {
  return resultStatus === "FINALIZED";
}

export function canFinalizeSessionResult(params: {
  resultStatus: MatchSessionResultStatus;
  judgingComplete: boolean;
}): boolean {
  if (params.resultStatus === "PUBLISHED" || params.resultStatus === "FINALIZED") return false;
  if (params.resultStatus === "NEEDS_VERDICT") return false;
  return params.judgingComplete;
}

export function canReopenSessionFinalization(resultStatus: MatchSessionResultStatus): boolean {
  return resultStatus === "FINALIZED" || resultStatus === "NEEDS_VERDICT";
}
