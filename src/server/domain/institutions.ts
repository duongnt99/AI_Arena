import { readFileSync } from "node:fs";
import { join } from "node:path";

export type ParsedInstitution = {
  code: string;
  name: string;
  normalizedName: string;
};

export type InstitutionCsvReport = {
  rawNumberedRows: number;
  validInstitutions: number;
  duplicateCodes: Array<{ code: string; names: string[] }>;
  duplicateNames: Array<{ name: string; codes: string[] }>;
  rowsMissingCode: number;
  rowsMissingName: number;
  conflicts: Array<{ code: string; names: string[] }>;
};

const UNICODE_DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;

export function normalizeInstitutionText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\u00a0/g, " ")
    .replace(UNICODE_DASHES, "-")
    .replace(/\(\*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeInstitutionCode(value: string): string {
  return normalizeInstitutionText(value).toUpperCase();
}

export function formatInstitutionOption(code: string, name: string): string {
  return `${code} — ${name}`;
}

export function parseInstitutionCsvContent(content: string): ParsedInstitution[] {
  const lines = content.split(/\r?\n/).slice(1);
  const byCode = new Map<string, ParsedInstitution>();

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split(",");
    const rowNumber = parts[0]?.trim();
    const code = normalizeInstitutionCode(parts[1] ?? "");
    const rawName = parts.slice(2).join(",").replace(/,\s*$/, "");
    const name = normalizeInstitutionText(rawName);
    if (!rowNumber || !code || !name) continue;

    const normalizedName = name.toLocaleLowerCase("vi");
    const existing = byCode.get(code);
    if (!existing) {
      byCode.set(code, { code, name, normalizedName });
      continue;
    }
    if (existing.normalizedName !== normalizedName) {
      throw new Error(`Mã trường trùng với tên khác nhau: ${code}`);
    }
  }

  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export function validateInstitutionCsv(content: string): InstitutionCsvReport {
  const lines = content.split(/\r?\n/).slice(1);
  let rawNumberedRows = 0;
  let rowsMissingCode = 0;
  let rowsMissingName = 0;
  const codeGroups = new Map<string, Set<string>>();
  const nameGroups = new Map<string, Set<string>>();

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split(",");
    const rowNumber = parts[0]?.trim();
    const code = normalizeInstitutionCode(parts[1] ?? "");
    const rawName = parts.slice(2).join(",").replace(/,\s*$/, "");
    const name = normalizeInstitutionText(rawName);
    if (!rowNumber) continue;
    rawNumberedRows += 1;
    if (!code) {
      rowsMissingCode += 1;
      continue;
    }
    if (!name) {
      rowsMissingName += 1;
      continue;
    }
    const codesForName = nameGroups.get(name.toLocaleLowerCase("vi")) ?? new Set<string>();
    codesForName.add(code);
    nameGroups.set(name.toLocaleLowerCase("vi"), codesForName);
    const namesForCode = codeGroups.get(code) ?? new Set<string>();
    namesForCode.add(name);
    codeGroups.set(code, namesForCode);
  }

  const duplicateCodes = [...codeGroups.entries()]
    .filter(([, names]) => names.size > 1)
    .map(([code, names]) => ({ code, names: [...names] }));
  const conflicts = duplicateCodes.filter((item) => {
    const normalized = new Set(item.names.map((name) => name.toLocaleLowerCase("vi")));
    return normalized.size > 1;
  });
  const duplicateNames = [...nameGroups.entries()]
    .filter(([, codes]) => codes.size > 1)
    .map(([name, codes]) => ({ name, codes: [...codes] }));

  let validInstitutions = 0;
  try {
    validInstitutions = parseInstitutionCsvContent(content).length;
  } catch {
    validInstitutions = 0;
  }

  return {
    rawNumberedRows,
    validInstitutions,
    duplicateCodes,
    duplicateNames,
    rowsMissingCode,
    rowsMissingName,
    conflicts,
  };
}

export function loadInstitutionsFromRepoCsv(): ParsedInstitution[] {
  const csvPath = join(process.cwd(), "prisma/data/List_uni.csv");
  return parseInstitutionCsvContent(readFileSync(csvPath, "utf8"));
}

function foldSearchText(value: string): string {
  return normalizeInstitutionText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("vi");
}

export function matchesInstitutionSearch(institution: ParsedInstitution, query: string): boolean {
  const normalizedQuery = foldSearchText(query);
  if (!normalizedQuery) return true;
  const haystacks = [
    institution.code,
    institution.name,
    institution.normalizedName,
  ].map(foldSearchText);
  return haystacks.some((value) => value.includes(normalizedQuery));
}
