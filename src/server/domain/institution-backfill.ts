import { normalizeInstitutionText } from "@/server/domain/institutions";

export type BackfillProfileInput = {
  id: string;
  institutionId: string | null;
  institution: string | null;
  customInstitutionName: string | null;
};

export type BackfillInstitutionRef = {
  id: string;
  code: string;
  normalizedName: string;
};

export type BackfillDecision =
  | { action: "skip"; reason: "already_canonical" }
  | { action: "match"; institutionId: string }
  | { action: "preserve_custom" }
  | { action: "set_custom"; customInstitutionName: string }
  | { action: "unmatched_empty" };

export function decideInstitutionBackfill(
  profile: BackfillProfileInput,
  byCode: Map<string, BackfillInstitutionRef>,
  byName: Map<string, BackfillInstitutionRef>,
): BackfillDecision {
  if (profile.institutionId) {
    return { action: "skip", reason: "already_canonical" };
  }

  if (profile.customInstitutionName?.trim()) {
    return { action: "preserve_custom" };
  }

  const raw = profile.institution?.trim();
  if (!raw) {
    return { action: "unmatched_empty" };
  }

  const codePrefix = raw.match(/^([A-Z]{2,4})\s*[—–-]\s*(.+)$/u);
  if (codePrefix) {
    const institution = byCode.get(codePrefix[1].toUpperCase());
    if (institution) {
      return { action: "match", institutionId: institution.id };
    }
  }

  const normalized = normalizeInstitutionText(raw).toLocaleLowerCase("vi");
  const institution = byName.get(normalized);
  if (institution) {
    return { action: "match", institutionId: institution.id };
  }

  return { action: "set_custom", customInstitutionName: raw };
}

export function distinctCustomInstitutionNames(
  profiles: Array<Pick<BackfillProfileInput, "institutionId" | "institution" | "customInstitutionName">>,
): number {
  const names = new Set<string>();
  for (const profile of profiles) {
    if (profile.institutionId) continue;
    const raw = profile.customInstitutionName?.trim() || profile.institution?.trim();
    if (!raw) continue;
    names.add(normalizeInstitutionText(raw).toLocaleLowerCase("vi"));
  }
  return names.size;
}
