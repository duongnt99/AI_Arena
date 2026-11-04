import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import type { AuditionRankingQueueFilter } from "@/lib/audition-ranking-filters";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  buildAuditionRankingExcelBuffer,
  loadAuditionRankingExcelRows,
} from "@/server/services/audition-ranking-export-service";

function parseQueue(value: string | null): AuditionRankingQueueFilter {
  if (value === "gap" || value === "band" || value === "tie") return value;
  return "";
}

export async function GET(request: Request) {
  const user = await requirePermission("finalist:manage");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }

  const url = new URL(request.url);
  const filters = {
    q: url.searchParams.get("q") ?? undefined,
    institution: url.searchParams.get("institution") ?? undefined,
    province: url.searchParams.get("province") ?? undefined,
    queue: parseQueue(url.searchParams.get("queue")),
  };

  try {
    const rows = await loadAuditionRankingExcelRows(competition.id, filters);
    const buffer = await buildAuditionRankingExcelBuffer(rows);
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "audition.ranking_export_excel",
      entityType: "Competition",
      entityId: competition.id,
      after: { rowCount: rows.length, filters },
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="bang-xep-hang-audition.xlsx"',
      },
    });
  } catch (error) {
    console.error("[audition-ranking/export]", error);
    return NextResponse.json({ error: "Không xuất được Excel." }, { status: 500 });
  }
}
