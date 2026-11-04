import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import {
  decideInstitutionBackfill,
  type BackfillDecision,
} from "../src/server/domain/institution-backfill";
import {
  loadInstitutionsFromRepoCsv,
  validateInstitutionCsv,
} from "../src/server/domain/institutions";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const prisma = new PrismaClient();

export async function seedInstitutions() {
  const csvPath = join(process.cwd(), "prisma/data/List_uni.csv");
  const content = readFileSync(csvPath, "utf8");
  const report = validateInstitutionCsv(content);
  if (report.conflicts.length > 0) {
    throw new Error(`Institution CSV conflicts: ${JSON.stringify(report.conflicts)}`);
  }
  const institutions = loadInstitutionsFromRepoCsv();
  let inserted = 0;
  let updated = 0;
  for (const institution of institutions) {
    const existing = await prisma.institution.findUnique({ where: { code: institution.code } });
    await prisma.institution.upsert({
      where: { code: institution.code },
      update: {
        name: institution.name,
        normalizedName: institution.normalizedName,
        active: true,
      },
      create: {
        code: institution.code,
        name: institution.name,
        normalizedName: institution.normalizedName,
        active: true,
      },
    });
    if (existing) updated += 1;
    else inserted += 1;
  }
  return { report, count: institutions.length, inserted, updated };
}

export type BackfillReport = {
  profilesConsidered: number;
  alreadyCanonical: number;
  matched: number;
  preserveCustom: number;
  setCustom: number;
  unmatchedEmpty: number;
  mutated: number;
};

export async function backfillProfileInstitutionIds(): Promise<BackfillReport> {
  const institutions = await prisma.institution.findMany({
    select: { id: true, code: true, name: true, normalizedName: true },
  });
  const byCode = new Map(institutions.map((item) => [item.code.toUpperCase(), item]));
  const byName = new Map(institutions.map((item) => [item.normalizedName, item]));

  const profiles = await prisma.participantProfile.findMany({
    select: { id: true, institutionId: true, institution: true, customInstitutionName: true },
  });

  const report: BackfillReport = {
    profilesConsidered: profiles.length,
    alreadyCanonical: 0,
    matched: 0,
    preserveCustom: 0,
    setCustom: 0,
    unmatchedEmpty: 0,
    mutated: 0,
  };

  for (const profile of profiles) {
    const decision = decideInstitutionBackfill(profile, byCode, byName);
    const mutated = await applyBackfillDecision(profile.id, decision);
    tallyBackfillDecision(report, decision, mutated);
  }

  return report;
}

function tallyBackfillDecision(
  report: BackfillReport,
  decision: BackfillDecision,
  mutated: boolean,
) {
  switch (decision.action) {
    case "skip":
      report.alreadyCanonical += 1;
      break;
    case "match":
      report.matched += 1;
      break;
    case "preserve_custom":
      report.preserveCustom += 1;
      break;
    case "set_custom":
      report.setCustom += 1;
      break;
    case "unmatched_empty":
      report.unmatchedEmpty += 1;
      break;
  }
  if (mutated) report.mutated += 1;
}

async function applyBackfillDecision(profileId: string, decision: BackfillDecision): Promise<boolean> {
  switch (decision.action) {
    case "skip":
    case "preserve_custom":
    case "unmatched_empty":
      return false;
    case "match": {
      const result = await prisma.participantProfile.updateMany({
        where: { id: profileId, institutionId: null },
        data: { institutionId: decision.institutionId },
      });
      return result.count > 0;
    }
    case "set_custom": {
      const result = await prisma.participantProfile.updateMany({
        where: { id: profileId, institutionId: null },
        data: { customInstitutionName: decision.customInstitutionName },
      });
      return result.count > 0;
    }
  }
}

async function main() {
  const seed = await seedInstitutions();
  const backfill = await backfillProfileInstitutionIds();
  console.log(
    JSON.stringify(
      {
        institutionsSeeded: seed.count,
        institutionsInserted: seed.inserted,
        institutionsUpdated: seed.updated,
        csvReport: seed.report,
        backfill,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1]?.endsWith("seed-institutions.ts")) {
  main()
    .catch((error) => {
      console.error(error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
