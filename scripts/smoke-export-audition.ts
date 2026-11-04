import { prisma } from "../src/lib/db/prisma";
import { submissionVersionExportFieldValues } from "../src/lib/submission-version-export";
import { toAuditionSubmissionCode } from "../src/server/domain/audition-submission-code";

const TARGET = process.argv[2] ?? "AUD-aa6f41ffa6";

async function main() {
  const subs = await prisma.submission.findMany({
    where: { deletedAt: null, currentVersionId: { not: null } },
    select: {
      id: true,
      currentVersion: true,
      registration: { select: { team: { select: { teamName: true, teamCode: true } } } },
    },
  });
  let hit = subs.find((s) => toAuditionSubmissionCode(s.id) === TARGET);
  if (!hit) {
    hit = subs.find((s) => (s.registration.team?.teamName ?? "").includes("TradAI"));
  }
  if (!hit) {
    console.log("NOT_FOUND");
    process.exit(1);
  }
  const cells = submissionVersionExportFieldValues(hit.currentVersion);
  const keys = [
    "target_users",
    "solution_summary",
    "expected_impact",
    "gemini_usage_summary",
    "prompting_process_summary",
    "technical_approach",
    "problem_statement",
    "intro_video_url",
    "demo_url",
    "repository_url",
    "gemini_conversation_url",
    "design_slide_url",
  ];
  console.log(
    JSON.stringify(
      {
        code: toAuditionSubmissionCode(hit.id),
        team: hit.registration.team?.teamName,
        teamCode: hit.registration.team?.teamCode,
        fields: Object.fromEntries(
          keys.map((k) => [k, { len: (cells[k] ?? "").length, head: (cells[k] ?? "").slice(0, 120) }]),
        ),
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
