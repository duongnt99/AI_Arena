import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import type { SubmissionStatus } from "@prisma/client";
import { requirePermission } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  MAX_BULK_ZIP_BYTES,
  prepareBulkSubmissionZip,
  validateBulkSubmissionZip,
} from "@/server/services/admin-submission-export-service";

const VALID_STATUSES = new Set<string>([
  "ALL",
  "DRAFT",
  "SUBMITTED",
  "WITHDRAWN",
  "LOCKED",
  "UNDER_REVIEW",
  "SCORED",
  "NEEDS_UPDATE",
]);

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export async function GET(request: Request) {
  const user = await requirePermission("submission:manage");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }

  const url = new URL(request.url);
  const statusParam = url.searchParams.get("status") ?? "ALL";
  const status = (VALID_STATUSES.has(statusParam) ? statusParam : "ALL") as SubmissionStatus | "ALL";
  const search = url.searchParams.get("q")?.trim() ?? "";

  try {
    if (url.searchParams.get("probe") === "1") {
      const validation = await validateBulkSubmissionZip({
        competitionId: competition.id,
        status,
        search,
      });
      if (!validation.ok) {
        if (validation.reason === "EMPTY") {
          return NextResponse.json(
            { ok: false, error: "Không có bài nộp hợp lệ để tải." },
            { status: 404 },
          );
        }
        return NextResponse.json(
          {
            ok: false,
            error: `Tổng dung lượng tệp (${formatBytes(validation.totalBytes)}) vượt giới hạn an toàn ${formatBytes(validation.maxBytes)}. Vui lòng lọc để tải theo lô nhỏ hơn.`,
            code: "BULK_ZIP_TOO_LARGE",
          },
          { status: 413 },
        );
      }
      return NextResponse.json(validation);
    }

    const prepared = await prepareBulkSubmissionZip({
      competitionId: competition.id,
      status,
      search,
    });
    if (!prepared.ok) {
      if (prepared.reason === "EMPTY") {
        return NextResponse.json(
          { error: "Không có bài nộp hợp lệ để tải (DRAFT và bài chưa nộp không được đưa vào gói)." },
          { status: 404 },
        );
      }
      return NextResponse.json(
        {
          error: `Tổng dung lượng tệp (${formatBytes(prepared.totalBytes)}) vượt giới hạn an toàn ${formatBytes(prepared.maxBytes)}. Vui lòng lọc theo trạng thái/tìm kiếm để tải theo lô nhỏ hơn.`,
          code: "BULK_ZIP_TOO_LARGE",
          totalBytes: prepared.totalBytes,
          maxBytes: MAX_BULK_ZIP_BYTES,
        },
        { status: 413 },
      );
    }

    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "submission.download_all_zip",
      entityType: "Competition",
      entityId: competition.id,
      after: { submissionCount: prepared.submissionCount, status, search: search || null },
    });

    const webStream = Readable.toWeb(prepared.stream) as ReadableStream;
    return new NextResponse(webStream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${prepared.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[admin/submissions/download-all]", error);
    return NextResponse.json({ error: "Không tạo được gói ZIP bài nộp." }, { status: 500 });
  }
}
