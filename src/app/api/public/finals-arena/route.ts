import { NextResponse } from "next/server";
import {
  assertPublicArenaPayloadSafe,
  getPublicFinalsArenaPayload,
} from "@/server/services/public-finals-arena-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await getPublicFinalsArenaPayload();
  assertPublicArenaPayloadSafe(payload);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "public, max-age=0, s-maxage=2, stale-while-revalidate=5" },
  });
}
