import { NextResponse } from "next/server";
import {
  authorizeSchoolStatisticsApi,
  schoolStatisticsCacheHeaders,
} from "@/lib/admin/school-statistics-api-auth";
import { isValidSchoolStatisticsInstitutionKey } from "@/lib/admin/school-statistics-institution-key";
import { getSchoolStatisticsInstitutionDrillDown } from "@/server/services/school-statistics-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ institutionKey: string }> },
) {
  const authResult = await authorizeSchoolStatisticsApi();
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.message }, { status: authResult.status });
  }

  const { institutionKey: rawKey } = await context.params;
  const institutionKey = decodeURIComponent(rawKey);
  if (!isValidSchoolStatisticsInstitutionKey(institutionKey)) {
    return NextResponse.json({ error: "Mã trường không hợp lệ." }, { status: 400 });
  }

  const drillDown = await getSchoolStatisticsInstitutionDrillDown(institutionKey);
  if (!drillDown) {
    return NextResponse.json({ error: "Không tìm thấy trường." }, { status: 404 });
  }

  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      ...drillDown,
    },
    {
      headers: schoolStatisticsCacheHeaders,
    },
  );
}
