import type { MatchFormat, MatchSessionResultStatus } from "@prisma/client";

/** Public APIs must not expose group-ranking outcomes until BTC publishes results. */
export function isGroupRankingResultPublic(params: {
  format: MatchFormat;
  resultStatus: MatchSessionResultStatus;
}): boolean {
  if (params.format !== "GROUP_RANKING") {
    return true;
  }
  return params.resultStatus === "PUBLISHED";
}

/** Legacy public surfaces may only show a group-ranking outcome after publication. */
export function shouldExposePublicMatchWinner(params: {
  format: MatchFormat;
  resultStatus: MatchSessionResultStatus;
}): boolean {
  return isGroupRankingResultPublic(params);
}

export function shouldExposeLegacyHeadToHeadScores(params: {
  format: MatchFormat;
  publicStatus: string;
  publicScoresEnabled: boolean;
}): boolean {
  if (params.format === "GROUP_RANKING") {
    return false;
  }
  return params.publicScoresEnabled && params.publicStatus === "PUBLISHED";
}
