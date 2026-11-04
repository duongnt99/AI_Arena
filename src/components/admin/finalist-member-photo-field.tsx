"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cropImageToSquareJpeg } from "@/lib/image/crop-square-jpeg";
import {
  uploadFinalistPublicImageAction,
  type FinalistProfileAdminState,
} from "@/server/actions/finalist-public-profile-actions";

const idle: FinalistProfileAdminState = { ok: true, message: "" };

export function FinalistMemberPhotoField({
  finalistId,
  teamMemberId,
  photoAssetId,
  onChange,
}: {
  finalistId: string;
  teamMemberId: string;
  photoAssetId: string | null;
  onChange: (assetId: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const adminSrc = photoAssetId
    ? `/api/admin/finalist-assets/${photoAssetId}?finalistId=${encodeURIComponent(finalistId)}`
    : null;
  const displaySrc = previewUrl ?? adminSrc;

  async function uploadBlob(blob: Blob, filename: string) {
    setPending(true);
    setMessage("");
    try {
      const fd = new FormData();
      fd.set("finalistId", finalistId);
      fd.set("teamMemberId", teamMemberId);
      fd.set("file", new File([blob], filename, { type: blob.type || "image/jpeg" }));
      const result = await uploadFinalistPublicImageAction(idle, fd);
      if (!result.ok || !result.assetId) {
        setMessage(result.message);
        return;
      }
      onChange(result.assetId);
      setPreviewUrl(null);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="h-20 w-20 overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-[#e8f0fe] to-[#fef7e0] shadow-sm">
        {displaySrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={displaySrc} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">Chưa có ảnh</div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const cropped = await cropImageToSquareJpeg(file);
              const objectUrl = URL.createObjectURL(cropped);
              setPreviewUrl(objectUrl);
              await uploadBlob(cropped, `${teamMemberId}.jpg`);
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Upload thất bại.");
            }
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => inputRef.current?.click()}>
            {pending ? "Đang tải…" : photoAssetId ? "Thay ảnh" : "Upload ảnh"}
          </Button>
          {photoAssetId ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                onChange(null);
                setPreviewUrl(null);
                setMessage("");
              }}
            >
              Xóa ảnh
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-slate-500">JPG/PNG/WebP, tối đa 5MB. Ảnh được cắt vuông tự động trước khi lưu.</p>
        {message ? <p className="text-xs text-red-700">{message}</p> : null}
      </div>
    </div>
  );
}
