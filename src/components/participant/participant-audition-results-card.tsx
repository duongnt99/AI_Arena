import Link from "next/link";
import { Card } from "@/components/ui/form";
import { PreformattedCommentText } from "@/components/scoring/preformatted-comment-text";
import type { ParticipantAuditionResultsView } from "@/server/services/participant-audition-results-service";

export function ParticipantAuditionResultsCard({ results }: { results: ParticipantAuditionResultsView }) {
  return (
    <Card className="mt-8 border-sky-200 bg-sky-50/40">
      <h2 className="text-xl font-semibold text-sky-950">Kết quả Audition</h2>
      <p className="mt-1 text-sm text-sky-900/90">
        Ban Tổ chức đã công bố kết quả vòng tuyển chọn. Dưới đây là điểm chính thức và phản hồi ẩn danh từ hai
        reviewer.
      </p>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium text-slate-600">Kết quả vòng tuyển chọn</dt>
          <dd className="mt-1 text-base font-semibold text-slate-900">
            {results.selectedForFinals ? "Được chọn vào Chung kết" : "Không được chọn vào Chung kết"}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-600">Điểm chính thức của BTC</dt>
          <dd className="mt-1 text-base font-semibold text-slate-900">{results.officialScoreDisplay}</dd>
          <dd className="text-xs text-slate-500">Thang 100 · nguồn điểm chuẩn hóa BTC</dd>
        </div>
      </dl>

      {results.finalistsPageEnabled ? (
        <p className="mt-4 text-sm">
          <Link href="/finalists" className="font-medium text-sky-800 underline">
            Xem danh sách các đội vào Chung kết
          </Link>
        </p>
      ) : (
        <p className="mt-4 text-sm text-slate-600">Danh sách Chung kết công khai sẽ được BTC công bố trên website.</p>
      )}

      <div className="mt-6 space-y-4">
        {results.reviewers.map((reviewer) => (
          <div key={reviewer.slot} className="rounded-xl border border-white bg-white p-4 shadow-sm">
            <h3 className="font-semibold text-slate-900">{reviewer.label}</h3>
            {reviewer.overallComment ? (
              <div className="mt-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Nhận xét tổng</p>
                <PreformattedCommentText className="mt-1 text-sm text-slate-700">
                  {reviewer.overallComment}
                </PreformattedCommentText>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Không có nhận xét tổng.</p>
            )}
            {reviewer.criteriaComments.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {reviewer.criteriaComments.map((item) => (
                  <li key={`${reviewer.slot}-${item.titleVi}`} className="rounded-lg bg-slate-50 p-2 text-sm">
                    <p className="font-medium text-slate-800">{item.titleVi}</p>
                    <PreformattedCommentText className="mt-1 text-slate-600">{item.comment}</PreformattedCommentText>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
        {results.reviewers.length === 0 ? (
          <p className="text-sm text-slate-600">Chưa có phản hồi reviewer để hiển thị.</p>
        ) : null}
      </div>
    </Card>
  );
}
