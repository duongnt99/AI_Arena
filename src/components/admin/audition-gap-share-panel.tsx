"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  syncAuditionGapGoogleSheetsAction,
  type AuditionGapSheetsSyncState,
} from "@/server/actions/audition-score-gap-share-actions";
import type { GoogleSheetsRuntimeInfo } from "@/server/integrations/google-sheets/config";

const idle: AuditionGapSheetsSyncState = { ok: true, message: "" };

export function AuditionGapSharePanel(props: {
  gapCount: number;
  sheets: GoogleSheetsRuntimeInfo;
}) {
  const [state, action, pending] = useActionState(syncAuditionGapGoogleSheetsAction, idle);

  async function copySheetLink() {
    if (!props.sheets.configured) return;
    await navigator.clipboard.writeText(props.sheets.spreadsheetUrl);
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
      <h2 className="font-semibold text-amber-950">Chia sẻ bài chênh lệch ≥ 3.0/10</h2>
      <p className="mt-1 text-sm text-amber-900/90">
        Nguồn: <code>rankSubmissions()</code> — chỉ hai phiếu <strong>SUBMITTED</strong> hợp lệ (lượt chính thức
        mới nhất). Excel và Google Sheets dùng cùng cột: mã AUD, họ tên &amp; email hai reviewer, trạng thái rà soát.
        Không có tên đội, điểm chi tiết hay ranking.
      </p>
      <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">
        <strong>Lưu ý bảo mật:</strong> Google Sheets đang là <strong>Anyone with the link → Viewer</strong>. Bảng có
        tên/email giám khảo — chỉ chia link cho người được BTC cho phép. Hệ thống không đổi quyền Drive (
        <code>GOOGLE_SHEETS_MANAGE_VIEWERS=0</code>).
      </p>
      <p className="mt-2 text-sm font-medium text-amber-950">
        Hiện có <strong>{props.gapCount}</strong> bài đạt ngưỡng.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <a href="/api/admin/audition-score-gaps/export">Xuất Excel bài chấm lệch ≥ 3 điểm</a>
        </Button>
        <form action={action}>
          <Button type="submit" size="sm" disabled={pending || !props.sheets.configured}>
            {pending ? "Đang đồng bộ…" : "Đồng bộ Google Sheets"}
          </Button>
        </form>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!props.sheets.configured}
          onClick={() => void copySheetLink()}
        >
          Sao chép link Google Sheets
        </Button>
      </div>
      {!props.sheets.configured ? (
        <p className="mt-2 text-sm text-amber-900">{props.sheets.message}</p>
      ) : (
        <p className="mt-2 text-xs text-amber-900/80">
          Spreadsheet: <span className="font-mono">{props.sheets.spreadsheetId}</span> · tab{" "}
          <span className="font-mono">{props.sheets.sheetName}</span>
        </p>
      )}
      {state.message ? (
        <p className={state.ok ? "mt-2 text-sm text-emerald-800" : "mt-2 text-sm text-red-800"} role="status">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
