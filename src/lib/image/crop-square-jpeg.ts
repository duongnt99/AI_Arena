/** Center square crop + resize — chỉ dùng cho ảnh chân dung thành viên (không dùng ảnh đội). */
export async function cropImageToSquareJpeg(file: File, size = 640): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = Math.floor((bitmap.width - side) / 2);
  const sy = Math.floor((bitmap.height - side) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không khởi tạo canvas.");

  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("Không xử lý được ảnh."));
        else resolve(blob);
      },
      "image/jpeg",
      0.9,
    );
  });
}
