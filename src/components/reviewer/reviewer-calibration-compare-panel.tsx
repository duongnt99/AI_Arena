import type { ReviewerCalibrationPeerView } from "@/server/services/audition-score-calibration-service";
import { formatScoreDisplay } from "@/server/domain/scoring";
import { PreformattedCommentText } from "@/components/scoring/preformatted-comment-text";

export function ReviewerCalibrationComparePanel({
  calibration,
}: {
  calibration: ReviewerCalibrationPeerView;
}) {
  if (!calibration.active) return null;

  return (
    <section className="mt-6 rounded-xl border border-amber-300 bg-amber-50/80 p-4">
      <h2 className="font-semibold text-amber-950">Đối chiếu hiệu chỉnh điểm</h2>
      <p className="mt-1 text-sm text-amber-900">{calibration.statusLabel}</p>
      {calibration.gapNeedsReviewBefore || calibration.gapNeedsReviewAfter ? (
        <p className="mt-2 rounded-lg bg-amber-200/60 px-3 py-2 text-sm font-medium text-amber-950">
          Cảnh báo: chênh lệch ≥ 3.0/10
          {calibration.gapBeforeOutOfTen ? ` (trước: ${calibration.gapBeforeOutOfTen}/10)` : ""}
          {calibration.gapAfterOutOfTen ? ` · sau: ${calibration.gapAfterOutOfTen}/10` : ""}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-amber-200 bg-white p-3 text-sm">
          <h3 className="font-semibold">Điểm trước hiệu chỉnh (bạn)</h3>
          {calibration.selfPreCalibration ? (
            <>
              <p className="mt-1">
                Tổng: {formatScoreDisplay(calibration.selfPreCalibration.totalNormalized)}/100 (
                {calibration.selfPreCalibration.totalOutOfTen}/10)
              </p>
              <ul className="mt-2 space-y-1">
                {calibration.selfPreCalibration.criteria.map((c) => (
                  <li key={c.criterionId}>
                    {c.titleVi} ({c.weight}%): {c.rawScore}/{c.maxScore}
                  </li>
                ))}
              </ul>
              <div className="mt-2 text-slate-700">
                <span className="font-medium">Nhận xét:</span>
                {calibration.selfPreCalibration.overallComment ? (
                  <PreformattedCommentText className="mt-1">
                    {calibration.selfPreCalibration.overallComment}
                  </PreformattedCommentText>
                ) : (
                  <span className="ml-1">—</span>
                )}
              </div>
            </>
          ) : (
            <p className="text-slate-500">Chưa có snapshot.</p>
          )}
        </div>

        <div className="rounded-lg border border-amber-200 bg-white p-3 text-sm">
          <h3 className="font-semibold">Reviewer còn lại (snapshot trước hiệu chỉnh)</h3>
          {calibration.peerFrozen ? (
            <>
              <p className="mt-1 text-xs text-slate-500">{calibration.peerFrozen.reviewerName}</p>
              <p className="mt-1">
                Tổng: {formatScoreDisplay(calibration.peerFrozen.totalNormalized)}/100 (
                {calibration.peerFrozen.totalOutOfTen}/10)
              </p>
              <ul className="mt-2 space-y-1">
                {calibration.peerFrozen.criteria.map((c) => (
                  <li key={c.criterionId}>
                    {c.titleVi} ({c.weight}%): {c.rawScore}/{c.maxScore}
                  </li>
                ))}
              </ul>
              <div className="mt-2 text-slate-700">
                <span className="font-medium">Nhận xét:</span>
                {calibration.peerFrozen.overallComment ? (
                  <PreformattedCommentText className="mt-1">
                    {calibration.peerFrozen.overallComment}
                  </PreformattedCommentText>
                ) : (
                  <span className="ml-1">—</span>
                )}
              </div>
            </>
          ) : (
            <p className="text-slate-500">Chưa có snapshot đối chiếu.</p>
          )}
        </div>
      </div>

      {calibration.peerCurrent ? (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-sm">
          <h3 className="font-semibold text-emerald-900">Điểm sau hiệu chỉnh (reviewer còn lại — đã nộp lại)</h3>
          <p className="mt-1">
            Tổng: {formatScoreDisplay(calibration.peerCurrent.totalNormalized)}/100 (
            {calibration.peerCurrent.totalOutOfTen}/10)
          </p>
          <div className="mt-2 text-slate-700">
            <span className="font-medium">Nhận xét:</span>
            {calibration.peerCurrent.overallComment ? (
              <PreformattedCommentText className="mt-1">{calibration.peerCurrent.overallComment}</PreformattedCommentText>
            ) : (
              <span className="ml-1">—</span>
            )}
          </div>
        </div>
      ) : null}

      <p className="mt-3 text-xs text-amber-900/80">
        Phần &quot;Điểm đang điều chỉnh&quot; là phiếu nháp của bạn trong form chấm bên dưới (sao chép từ phiếu đã nộp
        khi BTC mở lại).
      </p>
    </section>
  );
}
