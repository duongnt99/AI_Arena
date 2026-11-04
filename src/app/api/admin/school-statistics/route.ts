import { NextResponse } from "next/server";
import {
  authorizeSchoolStatisticsApi,
  schoolStatisticsCacheHeaders,
} from "@/lib/admin/school-statistics-api-auth";
import { getSchoolStatistics } from "@/server/services/school-statistics-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const authResult = await authorizeSchoolStatisticsApi();
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.message }, { status: authResult.status });
  }

  const stats = await getSchoolStatistics();
  return NextResponse.json(stats, {
    headers: schoolStatisticsCacheHeaders,
  });
}
