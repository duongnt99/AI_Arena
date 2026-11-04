import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  deleteLiveScreenThumbnailForRegistration,
  uploadLiveScreenThumbnail,
} from "@/server/services/live-screen-thumbnail-service";
import { validatePublisherAccess } from "@/server/services/live-screen-service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  try {
    const formData = await request.formData();
    const contestSessionId = String(formData.get("contestSessionId") ?? "");
    const file = formData.get("file");
    if (!contestSessionId || !(file instanceof Blob)) {
      return NextResponse.json({ error: "Thiếu dữ liệu thumbnail." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadLiveScreenThumbnail({
      userId: session.user.id,
      contestSessionId,
      body: buffer,
      contentType: file.type || "image/jpeg",
    });
    return NextResponse.json({ ok: true, updatedAt: result.updatedAt });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể lưu thumbnail." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  try {
    const body = (await request.json()) as { contestSessionId?: string };
    const contestSessionId = String(body.contestSessionId ?? "");
    if (!contestSessionId) {
      return NextResponse.json({ error: "Thiếu phiên thi." }, { status: 400 });
    }
    const { match, registration } = await validatePublisherAccess({
      userId: session.user.id,
      contestSessionId,
    });
    await deleteLiveScreenThumbnailForRegistration({
      competitionId: match.competitionId,
      contestSessionId,
      registrationId: registration.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không thể xóa thumbnail." },
      { status: 400 },
    );
  }
}
