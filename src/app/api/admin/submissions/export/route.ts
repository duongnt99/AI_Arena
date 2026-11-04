import { NextResponse } from "next/server";
import type { SubmissionStatus } from "@prisma/client";
import { requirePermission } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit";
import { getProductionCompetition } from "@/server/services/competition-service";
import { buildAdminSubmissionsExcelBuffer } from "@/server/services/admin-submission-export-service";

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
    const { buffer, filename, rowCount } = await buildAdminSubmissionsExcelBuffer({
      competitionId: competition.id,
      status,
      search,
    });
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "submission.export_excel",
      entityType: "Competition",
      entityId: competition.id,
      after: { rowCount, status, search: search || null },
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[admin/submissions/export]", error);
    return NextResponse.json({ error: "Không xuất được file Excel bài nộp." }, { status: 500 });
  }
}
