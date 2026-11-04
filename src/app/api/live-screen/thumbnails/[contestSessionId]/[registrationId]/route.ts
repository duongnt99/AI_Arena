import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import type { Role } from "@/server/domain/permissions";
import {
  assertCanReadLiveScreenThumbnail,
  getLiveScreenThumbnailBody,
  getLiveScreenThumbnailHead,
} from "@/server/services/live-screen-thumbnail-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ contestSessionId: string; registrationId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  const { contestSessionId, registrationId } = await context.params;
  const metaOnly = new URL(request.url).searchParams.get("meta") === "1";

  try {
    const { objectKey } = await assertCanReadLiveScreenThumbnail({
      userId: session.user.id,
      roles: session.user.roles as Role[],
      contestSessionId,
      registrationId,
    });
    const head = await getLiveScreenThumbnailHead(objectKey);
    if (metaOnly) {
      return NextResponse.json({
        updatedAt: head.updatedAt,
        stale: head.stale || !head.exists,
      });
    }
    if (!head.exists || head.stale) {
      return NextResponse.json({ error: "Thumbnail không khả dụng." }, { status: 404 });
    }
    const { body, contentType } = await getLiveScreenThumbnailBody(objectKey);
    return new NextResponse(body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không có quyền xem thumbnail." },
      { status: 403 },
    );
  }
}
