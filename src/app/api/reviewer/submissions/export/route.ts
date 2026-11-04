import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { getProductionCompetition } from "@/server/services/competition-service";
import { buildReviewerSubmissionsExcelBuffer } from "@/server/services/reviewer-export-import-service";
import {
  requireReviewerApiUser,
  ReviewerApiForbiddenError,
  ReviewerApiUnauthorizedError,
  reviewerApiForbiddenResponse,
  reviewerApiUnauthorizedResponse,
} from "@/server/services/reviewer-api-auth";

export async function GET() {
  try {
    const user = await requireReviewerApiUser();
    const competition = await getProductionCompetition();
    if (!competition) {
      return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
    }

    const { buffer, filename, rowCount } = await buildReviewerSubmissionsExcelBuffer(user.id);
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "reviewer.export_submissions_excel",
      entityType: "User",
      entityId: user.id,
      after: { rowCount },
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    if (error instanceof ReviewerApiUnauthorizedError) {
      return reviewerApiUnauthorizedResponse();
    }
    if (error instanceof ReviewerApiForbiddenError) {
      return reviewerApiForbiddenResponse();
    }
    console.error("[reviewer/submissions/export]", error);
    return NextResponse.json({ error: "Không xuất được Excel hồ sơ." }, { status: 500 });
  }
}
