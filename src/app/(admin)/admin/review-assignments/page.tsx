import { prisma } from "@/lib/db/prisma";
import { autoAssignAction } from "@/server/actions/admin-actions";
import { Button } from "@/components/ui/button";
import { Card, Badge } from "@/components/ui/form";
import { requirePermission } from "@/lib/auth/guards";
import { AssignReviewerForm, UnassignReviewerForm } from "@/components/admin/review-assign-form";
import { reviewStatusLabel } from "@/lib/status-labels";
import { ReviewAssignmentImportExportPanel } from "@/components/admin/review-assignment-import-export";
import { getProductionCompetition } from "@/server/services/competition-service";
import { assignAuditionSubmissionCodes } from "@/server/domain/audition-submission-code";
import {
  assignmentProgressLabel,
  countSubmittedReviewAssignments,
} from "@/server/services/review-assignment-progress";
import { AUDITION_REVIEW_PIPELINE } from "@/server/domain/audition-eligibility";
import { SubmissionStatus } from "@prisma/client";
import { AuditionReviewLockForm } from "@/components/admin/audition-review-lock-form";
import Link from "next/link";

export default async function Page() {
  await requirePermission("review:assign");
  const competition = await getProductionCompetition();
  const requiredReviewers = competition?.settings.numberOfReviewersPerSubmission ?? 2;

  const [items, submissions, reviewers] = await Promise.all([
    prisma.reviewAssignment.findMany({
      include: {
        reviewer: true,
        submission: { include: { registration: { include: { team: true } }, currentVersion: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.submission.findMany({
      where: {
        deletedAt: null,
        currentVersionId: { not: null },
        status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
        registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
      },
      include: {
        registration: { include: { team: true, owner: { include: { profile: true } } } },
        currentVersion: true,
        reviews: {
          where: { status: { not: "DECLINED" } },
          include: { reviews: { select: { status: true, attemptNumber: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.roleAssignment.findMany({
      where: { role: "REVIEWER", revokedAt: null, user: { deletedAt: null, status: { not: "DISABLED" } } },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const auditionCodes = assignAuditionSubmissionCodes(submissions.map((item) => item.id));
  const submissionProgress = submissions.map((item) => {
    const assigned = item.reviews.length;
    const submitted = countSubmittedReviewAssignments(item.reviews);
    return {
      id: item.id,
      auditionCode: auditionCodes.get(item.id) ?? "",
      label: `${item.registration.team?.teamName || item.registration.owner.profile?.fullName || item.registration.owner.email} · ${item.registration.code}`,
      progress: assignmentProgressLabel(assigned, requiredReviewers, submitted),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-3xl">Phân công chấm</h1>
        <p className="mt-2 text-sm text-slate-600">
          Mỗi bài Audition cần đúng {requiredReviewers} reviewer. Export Excel → điền reviewer → import xem trước →
          xác nhận.
        </p>
      </div>

      <Card>
        <h2 className="font-semibold">{competition?.settings.reviewEnabled ? "Chấm Audition đang mở" : "Chấm Audition đang khóa"}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Khi khóa, reviewer chỉ xem phiếu. Lưu nháp và nộp bị chặn trên server. Bảng xếp hạng vẫn xem được.
        </p>
        <div className="mt-3">
          <AuditionReviewLockForm reviewEnabled={competition?.settings.reviewEnabled ?? true} />
        </div>
        <p className="mt-3 text-sm">
          <Link href="/admin/finalists?queue=gap" className="text-blue-700 underline">Hàng đợi rà soát chênh lệch và top 6–12</Link>
        </p>
      </Card>

      <Card>
        <ReviewAssignmentImportExportPanel />
      </Card>

      <Card>
        <h2 className="font-semibold">Tiến độ phân công & chấm</h2>
        <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-sm">
          {submissionProgress.length === 0 ? (
            <li className="text-slate-500">Chưa có bài Audition.</li>
          ) : (
            submissionProgress.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1">
                <span>
                  <span className="font-mono text-slate-500">{row.auditionCode}</span> · {row.label}
                </span>
                <span className="text-slate-600">{row.progress}</span>
              </li>
            ))
          )}
        </ul>
      </Card>

      <Card>
        <h2 className="font-semibold">Gán tay</h2>
        <div className="mt-3">
          <AssignReviewerForm
            submissions={submissions.map((item) => ({
              id: item.id,
              label: `${item.registration.team?.teamName || item.registration.owner.profile?.fullName || item.registration.owner.email} · ${item.registration.code}${item.currentVersion?.submissionTitle ? ` · ${item.currentVersion.submissionTitle}` : ""}`,
            }))}
            reviewers={reviewers.map((item) => ({
              id: item.user.id,
              label: item.user.name ? `${item.user.name} — ${item.user.email}` : item.user.email,
            }))}
          />
        </div>
      </Card>
      <form action={autoAssignAction}>
        <Button type="submit" variant="outline">
          Tự động phân công cân bằng ({requiredReviewers} reviewer / bài)
        </Button>
      </form>
      <div className="space-y-2">
        {items.length === 0 ? <p className="text-sm text-slate-600">Chưa có phân công.</p> : null}
        {items.map((item) => (
          <Card key={item.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">
                {auditionCodes.get(item.submissionId) ?? ""} · {item.reviewer.email} →{" "}
                {item.submission.registration.team?.teamName || item.submission.registration.code}
              </p>
              <p className="text-sm text-slate-600">{item.submission.currentVersion?.submissionTitle || item.submission.registration.code}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{reviewStatusLabel(item.status)}</Badge>
              {item.status !== "SUBMITTED" && item.status !== "LOCKED" ? (
                <UnassignReviewerForm assignmentId={item.id} />
              ) : null}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
