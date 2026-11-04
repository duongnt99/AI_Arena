import Link from "next/link";

/** Shown on `/stage/venue` only — production current match scope. */
export function StageVenueProductionBanner() {
  return (
    <div className="mb-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 shadow-sm">
      <p className="font-semibold text-slate-900">Venue Production</p>
      <p className="mt-1 text-slate-600">
        Trang này lấy phiên từ cuộc thi chính thức (<code className="text-xs">/api/public/event-state</code>), không
        từ Finals Rehearsal.
      </p>
      <p className="mt-2 text-slate-600">
        Đang diễn tập? Mở{" "}
        <Link href="/admin/finals-rehearsal" className="font-medium text-blue-700 underline">
          Finals rehearsal
        </Link>
        , chọn run → <strong>Mở màn hình Venue (Rehearsal)</strong> hoặc đường dẫn{" "}
        <code className="text-xs">/admin/finals-rehearsal/[runId]/venue</code>.
      </p>
    </div>
  );
}
