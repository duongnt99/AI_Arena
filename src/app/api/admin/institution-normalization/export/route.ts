import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import { buildInstitutionNormalizationExport } from "@/server/services/institution-normalization-service";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await requirePermission("export:pii");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }
  try {
    const { buffer, summary } = await buildInstitutionNormalizationExport(competition.id);
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "institution.export_normalization",
      entityType: "Competition",
      entityId: competition.id,
      after: summary,
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="chuan-hoa-truong.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Không xuất được file chuẩn hóa trường." }, { status: 500 });
  }
}
