const CANONICAL_BY_CODE: Record<string, string> = {
  DCN: "HAUI — Trường Đại học Công nghiệp Hà Nội",
  "VNU-HCM": "VNU-HCM — Đại học Quốc gia TP.HCM",
  QHI: "UET — Trường Đại học Công nghệ (ĐHQG Hà Nội)",
  BVH: "PTIT — Học viện Công nghệ Bưu chính Viễn thông",
  KHA: "NEU — Trường Đại học Kinh tế Quốc dân",
};

const SHOUTING_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bĐẠI HỌC\b/g, "Đại học"],
  [/\bHỌC VIỆN\b/g, "Học viện"],
  [/\bTRƯỜNG\b/g, "Trường"],
];

function normalizeInstitutionCasing(text: string): string {
  let result = text;
  for (const [pattern, replacement] of SHOUTING_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function extractLeadingCode(raw: string): string | null {
  const match = raw.match(/^([A-Za-z0-9-]+)\s*(?:—|-|–)\s*/);
  return match?.[1]?.trim() ?? null;
}

/** Display-only label for public finalist cards; does not mutate DB institution data. */
export function formatFinalistInstitutionPublic(raw: string | null | undefined): string {
  if (!raw?.trim()) return "";
  const trimmed = raw.trim();
  if (/^swinburne\s+vietnam$/i.test(trimmed)) {
    return "Swinburne Vietnam";
  }

  const code = extractLeadingCode(trimmed);
  if (code && CANONICAL_BY_CODE[code]) {
    return CANONICAL_BY_CODE[code];
  }
  if (CANONICAL_BY_CODE[trimmed]) {
    return CANONICAL_BY_CODE[trimmed];
  }

  return normalizeInstitutionCasing(trimmed);
}
