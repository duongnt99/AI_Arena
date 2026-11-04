import { requireAnyRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { Card, Badge } from "@/components/ui/form";
import Link from "next/link";
import type { Metadata } from "next";
import { reviewStatusLabel } from "@/lib/status-labels";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  getActiveDraftReview,
  resolveReviewSubmissionLimit,
  reviewAttemptUsageLabel,
} from "@/server/domain/review-scoring";
import { listReviewerAssignmentsForUser } from "@/server/services/reviewer-blind-view";
import { toAuditionSubmissionCode } from "@/server/domain/audition-submission-code";
import { ReviewerExportImportPanel } from "@/components/reviewer/reviewer-export-import-panel";
import { ReviewerBulkSubmitPanel } from "@/components/reviewer/reviewer-bulk-submit-panel";

export const metadata: Metadata = { robots: { index: false, follow: false } };

function assignmentStatusLabel(item: {
  status: string;
  submittedAttemptCount: number;
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>;
}) {
  if (getActiveDraftReview(item.reviews)) {
    return "Đang có nháp";
  }
  return reviewStatusLabel(item.status);
}

export default async function Page() {
  const user = await requireAnyRole(["REVIEWER", "ADMIN", "SUPER_ADMIN"]);
  const competition = await getProductionCompetition();
  const competitionDefault = competition?.settings.reviewSubmissionLimit ?? 1;

  if (user.roles.includes("REVIEWER") && !user.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN")) {
    const assignments = await listReviewerAssignmentsForUser(user.id);
    return (
      <div className="mx-auto max-w-4xl p-6">
        <h1 className="display text-3xl">Reviewer</h1>
        <ReviewerExportImportPanel />
        <ReviewerBulkSubmitPanel />
        <div className="mt-4 space-y-3">
          {assignments.length === 0 ? (
            <p className="text-sm text-slate-600">Chưa có bài được phân công.</p>
          ) : null}
          {assignments.map((item) => (
            <Link key={item.id} href={`/reviewer/${item.id}`}>
              <Card
                className={`flex items-center justify-between gap-3 ${item.gapNeedsReview && item.calibrationActive ? "border-amber-400 bg-amber-50/50" : ""}`}
              >
                <div>
                  <span className="font-mono">{item.anonymousCode}</span>
                  {item.gapNeedsReview && item.calibrationActive ? (
                    <p className="mt-1 text-xs font-medium text-amber-800">Chênh lệch ≥ 3.0/10 — cần đối chiếu</p>
                  ) : null}
                  {item.submittedAttemptCount > 0 ? (
                    <p className="mt-1 text-xs text-slate-500">
                      {reviewAttemptUsageLabel(
                        item.submittedAttemptCount,
                        resolveReviewSubmissionLimit(item.reviewSubmissionLimit, competitionDefault),
                      )}
                    </p>
                  ) : null}
                </div>
                <Badge>{assignmentStatusLabel(item)}</Badge>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  const assignments = await prisma.reviewAssignment.findMany({
    include: {
      submission: {
        include: { currentVersion: true, registration: true },
      },
      reviews: { select: { status: true, attemptNumber: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="display text-3xl">Reviewer (admin)</h1>
      <div className="mt-4 space-y-3">
        {assignments.map((item) => (
          <Link key={item.id} href={`/reviewer/${item.id}`}>
            <Card className="flex items-center justify-between gap-3">
              <div>
                <span>
                  {toAuditionSubmissionCode(item.submission.id)} ·{" "}
                  {item.submission.currentVersion?.submissionTitle || item.submission.registration.code}
                </span>
              </div>
              <Badge>{assignmentStatusLabel(item)}</Badge>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
