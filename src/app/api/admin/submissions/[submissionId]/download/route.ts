import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  loadExportableSubmissionBundle,
  streamSingleSubmissionZip,
} from "@/server/services/admin-submission-export-service";

function contentDispositionAttachment(filename: string): string {
  const cleaned = filename.replace(/["\r\n]/g, "").slice(0, 180) || "download";
  return `attachment; filename="${cleaned}"`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ submissionId: string }> },
) {
  const user = await requirePermission("submission:manage");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }

  const { submissionId } = await context.params;
  try {
    const bundle = await loadExportableSubmissionBundle(submissionId);
    if (!bundle) {
      return NextResponse.json(
        { error: "Bài nộp không tồn tại, là DRAFT, hoặc không đủ điều kiện tải." },
        { status: 404 },
      );
    }

    const streamed = await streamSingleSubmissionZip(bundle);
    const isZip = streamed.fileCount > 1;
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "submission.download_files",
      entityType: "Submission",
      entityId: submissionId,
      after: { fileCount: streamed.fileCount, auditionCode: bundle.auditionCode },
    });

    const webStream = Readable.toWeb(streamed.stream) as ReadableStream;
    const contentType = isZip
      ? "application/zip"
      : bundle.files[0]?.contentType || "application/octet-stream";
    return new NextResponse(webStream, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": contentDispositionAttachment(streamed.filename),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NO_ATTACHMENTS") {
      return NextResponse.json({ error: "Bài nộp không có tệp đính kèm để tải." }, { status: 404 });
    }
    console.error("[admin/submissions/download]", submissionId, error);
    return NextResponse.json({ error: "Không tải được bài nộp." }, { status: 500 });
  }
}
