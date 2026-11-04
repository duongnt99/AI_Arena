import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { signedGetUrl } from "@/lib/storage";
import { submissionVersionReferencesAsset } from "@/server/domain/submission-version-assets";

export async function GET(
  request: Request,
  context: { params: Promise<{ submissionId: string; assetId: string }> },
) {
  await requirePermission("submission:manage");
  const { submissionId, assetId } = await context.params;
  const url = new URL(request.url);
  const disposition = url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { currentVersion: true },
  });
  if (!submission || submission.deletedAt) {
    return NextResponse.json({ error: "Không tìm thấy bài nộp." }, { status: 404 });
  }
  if (!submissionVersionReferencesAsset(submission.currentVersion, assetId)) {
    return NextResponse.json({ error: "Tệp không thuộc phiên bản hiện tại của bài nộp." }, { status: 404 });
  }

  const asset = await prisma.fileAsset.findFirst({
    where: { id: assetId, deletedAt: null },
  });
  if (!asset) {
    return NextResponse.json({ error: "Tệp không tồn tại hoặc đã bị xóa." }, { status: 404 });
  }

  try {
    const downloadFilename =
      disposition === "attachment" ? asset.originalFilename : undefined;
    const signed = await signedGetUrl(asset.objectKey, 300, downloadFilename);
    return NextResponse.redirect(signed, { status: 302 });
  } catch (error) {
    console.error("[admin/submissions/assets]", submissionId, assetId, error);
    return NextResponse.json({ error: "Không mở được tệp từ kho lưu trữ." }, { status: 500 });
  }
}
