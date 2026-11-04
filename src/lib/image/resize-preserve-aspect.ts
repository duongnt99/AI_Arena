/** Resize for finalist team/hero uploads — never square-crop. */
export async function resizeImagePreserveAspect(
  file: File,
  maxEdge = 2400,
): Promise<{ blob: Blob; contentType: string; filename: string }> {
  const bitmap = await createImageBitmap(file);
  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không khởi tạo canvas.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const contentType =
    file.type === "image/png" ? "image/png" : file.type === "image/webp" ? "image/webp" : "image/jpeg";
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const baseName = file.name.replace(/\.[^.]+$/, "") || "team";

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) reject(new Error("Không xử lý được ảnh."));
        else resolve(result);
      },
      contentType,
      contentType === "image/jpeg" ? 0.92 : undefined,
    );
  });

  return { blob, contentType, filename: `${baseName}.${ext}` };
}
