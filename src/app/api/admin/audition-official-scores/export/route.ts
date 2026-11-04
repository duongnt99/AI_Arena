import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  assessAuditionOfficialExportGate,
  buildAuditionOfficialScoresExcelBuffer,
  loadAuditionOfficialExportRows,
  officialExportFingerprintRows,
} from "@/server/services/audition-official-export-service";
import { buildOfficialReviewSourceFingerprint } from "@/server/domain/audition-official-scores";

export async function GET() {
  const user = await requirePermission("finalist:manage");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }
  const gate = await assessAuditionOfficialExportGate(competition.id);
  if (!gate.ready) {
    return NextResponse.json(
      {
        error: "Chưa đủ 2 phiếu SUBMITTED cho mọi bài eligible.",
        incomplete: gate.incomplete.slice(0, 40),
        eligibleCount: gate.eligibleCount,
        completeCount: gate.completeCount,
      },
      { status: 409 },
    );
  }
  const rows = await loadAuditionOfficialExportRows(competition.id);
  const buffer = await buildAuditionOfficialScoresExcelBuffer(rows);
  const fingerprint = buildOfficialReviewSourceFingerprint(officialExportFingerprintRows(rows));
  await writeAuditLog({
    actorUserId: user.id,
    competitionId: competition.id,
    action: "audition.official_scores_export",
    entityType: "Competition",
    entityId: competition.id,
    after: { rowCount: rows.length, sourceFingerprint: fingerprint },
  });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="audition-tong-hop-diem.xlsx"',
      "X-Audition-Source-Fingerprint": fingerprint,
    },
  });
}
