/**
 * Compare old (participant province) vs new (institution locality) for all ranked teams.
 * Usage: pnpm exec tsx scripts/audit-audition-ranking-locality.ts
 */
import { getProductionCompetition } from "@/server/services/competition-service";
import { loadAuditionRankingAdminRows } from "@/server/services/audition-admin-insights-service";

async function main() {
  const competition = await getProductionCompetition();
  if (!competition) {
    console.error("No production competition");
    process.exit(1);
  }
  const rows = await loadAuditionRankingAdminRows(competition.id);
  let mismatches = 0;
  const samples: string[] = [];

  for (const row of rows) {
    const oldDisplay = row.team.participantProvinceOrCity ?? "—";
    const newDisplay = row.team.institutionProvinceOrCity;
    if (oldDisplay !== newDisplay && oldDisplay !== "—") {
      mismatches += 1;
      if (samples.length < 15) {
        samples.push(
          `#${row.rank ?? "—"} ${row.code} | school=${newDisplay} | participant=${oldDisplay} | ${row.team.institution}`,
        );
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        totalRankedTeams: rows.length,
        rowsWhereParticipantDiffersFromSchoolLocality: mismatches,
        sampleMismatches: samples,
        teamP026RV6D54Z9: rows.find((r) => r.code === "P026-RV6D54Z9"),
        teamP026UXD92VE7: rows.find((r) => r.code === "P026-UXD92VE7"),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
