export type FinalistSearchableCandidate = {
  id: string;
  teamName: string;
  registrationCode: string;
  submissionId: string | null;
  submissionStatus: string | null;
  leaderName: string;
  leaderEmail: string;
};

export function filterFinalistCandidates<T extends FinalistSearchableCandidate>(
  candidates: T[],
  rawQuery: string,
): T[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return candidates;
  return candidates.filter((item) => {
    const haystack = [
      item.teamName,
      item.registrationCode,
      item.submissionId,
      item.submissionStatus,
      item.leaderName,
      item.leaderEmail,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
}
