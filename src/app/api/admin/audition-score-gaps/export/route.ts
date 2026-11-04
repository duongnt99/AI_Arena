import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  buildAuditionScoreGapExcelBuffer,
  loadAuditionScoreGapShareRows,
} from "@/server/services/audition-score-gap-export-service";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await requirePermission("review:assign");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }

  try {
    const rows = await loadAuditionScoreGapShareRows(competition.id);
    const buffer = await buildAuditionScoreGapExcelBuffer(rows);
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "audition.gap_export_excel",
      entityType: "Competition",
      entityId: competition.id,
      after: { rowCount: rows.length },
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="audition-chenh-lech-3-diem.xlsx"',
      },
    });
  } catch (error) {
    console.error("[audition-score-gaps/export]", error);
    return NextResponse.json({ error: "Không xuất được Excel." }, { status: 500 });
  }
}
