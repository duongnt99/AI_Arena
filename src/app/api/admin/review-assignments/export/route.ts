import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import { buildReviewAssignmentExportBuffer } from "@/server/services/review-assignment-import-export";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await requirePermission("review:assign");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }

  try {
    const buffer = await buildReviewAssignmentExportBuffer(competition.id);
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "review.export_assignments",
      entityType: "Competition",
      entityId: competition.id,
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="phan-cong-reviewer-audition.xlsx"',
      },
    });
  } catch (error) {
    console.error("[review-assignments/export]", error);
    return NextResponse.json({ error: "Không xuất được file phân công." }, { status: 500 });
  }
}
