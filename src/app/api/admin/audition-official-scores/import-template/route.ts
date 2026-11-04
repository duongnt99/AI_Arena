import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import { buildOfficialImportTemplateBuffer } from "@/server/services/audition-admin-normalized-service";

export async function GET() {
  await requirePermission("finalist:manage");
  const competition = await getProductionCompetition();
  if (!competition) {
    return NextResponse.json({ error: "Chưa có cuộc thi production." }, { status: 404 });
  }
  const buffer = await buildOfficialImportTemplateBuffer(competition.id);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-diem-chuan-btc.xlsx"',
    },
  });
}
