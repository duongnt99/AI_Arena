"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";

async function downloadViaFetch(href: string) {
  const response = await fetch(href, { credentials: "include" });
  const contentType = response.headers.get("Content-Type") ?? "";
  if (!response.ok) {
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error || "Không tải được file.");
    }
    throw new Error("Không tải được file.");
  }
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? "download";
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}

function downloadViaNavigation(href: string) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

type Mode = "fetch" | "navigate";

export function AdminSubmissionDownloadButton({
  href,
  label,
  busyLabel,
  mode = "navigate",
  variant = "outline",
  size = "sm",
  className,
}: {
  href: string;
  label: string;
  busyLabel: string;
  mode?: Mode;
  variant?: "outline" | "default" | "ghost" | "primary";
  size?: "sm" | "default";
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (mode === "fetch") {
        await downloadViaFetch(href);
      } else {
        downloadViaNavigation(href);
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được file.");
    } finally {
      setPending(false);
    }
  }, [href, mode, pending]);

  return (
    <div className={className}>
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() => void run()}
      >
        {pending ? busyLabel : label}
      </Button>
      {error ? <p className="mt-1 text-xs text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}

function buildExportQuery(status: string, search: string) {
  const params = new URLSearchParams();
  if (status && status !== "ALL") params.set("status", status);
  if (search.trim()) params.set("q", search.trim());
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function AdminSubmissionsExportToolbar({
  status,
  search,
}: {
  status: string;
  search: string;
}) {
  const query = buildExportQuery(status, search);
  const excelHref = `/api/admin/submissions/export${query}`;
  const zipHref = `/api/admin/submissions/download-all${query}`;
  const [zipError, setZipError] = useState<string | null>(null);
  const [zipPending, setZipPending] = useState(false);

  const downloadAll = useCallback(async () => {
    if (zipPending) return;
    setZipPending(true);
    setZipError(null);
    try {
      const probeHref = `${zipHref}${zipHref.includes("?") ? "&" : "?"}probe=1`;
      const probe = await fetch(probeHref, { credentials: "include" });
      const payload = (await probe.json()) as { ok?: boolean; error?: string };
      if (!probe.ok || !payload.ok) {
        throw new Error(payload.error || "Không tải được gói ZIP.");
      }
      downloadViaNavigation(zipHref);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } catch (err) {
      setZipError(err instanceof Error ? err.message : "Không tải được gói ZIP.");
    } finally {
      setZipPending(false);
    }
  }, [zipHref, zipPending]);

  return (
    <div className="mt-4 flex flex-wrap items-start gap-3">
      <AdminSubmissionDownloadButton
        href={excelHref}
        label="Xuất Excel"
        busyLabel="Đang tạo Excel…"
        mode="fetch"
      />
      <div>
        <Button type="button" variant="outline" disabled={zipPending} onClick={() => void downloadAll()}>
          {zipPending ? "Đang chuẩn bị file tải…" : "Tải tất cả bài đã nộp (.zip)"}
        </Button>
        {zipError ? <p className="mt-1 text-xs text-red-700" role="alert">{zipError}</p> : null}
      </div>
      <p className="text-xs text-slate-500 sm:max-w-md">
        Chỉ bài đã nộp hợp lệ (SUBMITTED, UNDER_REVIEW, SCORED, LOCKED). DRAFT không được xuất. Bộ lọc hiện tại
        áp dụng cho export, không giới hạn theo trang.
      </p>
    </div>
  );
}
