import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { getProductionCompetition } from "@/server/services/competition-service";
import { streamReviewerSubmissionsZip } from "@/server/services/reviewer-export-import-service";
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

    const { stream, filename, submissionCount } = await streamReviewerSubmissionsZip(user.id);
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "reviewer.export_submissions_zip",
      entityType: "User",
      entityId: user.id,
      after: { submissionCount },
    });

    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        "Content-Type": "application/zip",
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
    console.error("[reviewer/submissions/download-zip]", error);
    return NextResponse.json({ error: "Không tải được gói ZIP hồ sơ." }, { status: 500 });
  }
}
