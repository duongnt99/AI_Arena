import { Card } from "@/components/ui/form";
import type { AuditionResultsPublishCheckRow } from "@/server/services/participant-audition-results-service";

export function AuditionResultsPublishCheckPanel(props: {
  published: boolean;
  rows: AuditionResultsPublishCheckRow[];
}) {
  if (props.published) {
    return (
      <Card className="border-sky-200 bg-sky-50/50">
        <h2 className="font-semibold text-sky-950">Kiểm tra trước công bố kết quả thí sinh</h2>
        <p className="mt-2 text-sm text-sky-900">Kết quả Audition đã được công bố cho thí sinh (publishFinalists).</p>
      </Card>
    );
  }

  const missingScore = props.rows.filter((r) => !r.hasOfficialScore).length;
  const withRisks = props.rows.filter((r) => r.feedbackRiskCount > 0).length;

  return (
    <Card className="border-sky-200 bg-sky-50/50">
      <h2 className="font-semibold text-sky-950">Kiểm tra trước công bố kết quả thí sinh</h2>
      <p className="mt-2 text-sm text-sky-900/90">
        Thí sinh chỉ thấy điểm/nhận xét sau khi BTC bấm <strong>Công bố công khai</strong> (publishFinalists) — không
        phải khi chỉ Apply điểm chuẩn hoặc khóa danh sách finalist. Rà soát phản hồi ẩn danh trước khi công bố.
      </p>
      <ul className="mt-3 list-inside list-disc text-sm text-slate-700">
        <li>Bài eligible: {props.rows.length}</li>
        <li>Thiếu điểm chuẩn BTC (ACTIVE): {missingScore}</li>
        <li>Có cảnh báo nội dung phản hồi: {withRisks}</li>
      </ul>
      {withRisks > 0 ? (
        <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <p className="font-medium">Mẫu cảnh báo (email / định danh reviewer trong nhận xét):</p>
          <ul className="mt-2 space-y-1">
            {props.rows
              .filter((r) => r.feedbackRiskCount > 0)
              .slice(0, 12)
              .map((row) => (
                <li key={row.audCode}>
                  {row.teamLabel} ({row.audCode}): {row.riskSamples.join(", ") || "—"}
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      {missingScore > 0 ? (
        <p className="mt-3 text-sm text-amber-900">
          Còn {missingScore} bài chưa có điểm trong batch ADMIN_NORMALIZED ACTIVE — Apply điểm chuẩn trước khi công bố.
        </p>
      ) : null}
    </Card>
  );
}
