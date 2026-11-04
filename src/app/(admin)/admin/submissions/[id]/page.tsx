import { prisma } from "@/lib/db/prisma";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/form";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/guards";
import { hasPermission, type Role } from "@/server/domain/permissions";
import { getActiveDraftReview, getLatestSubmittedReview } from "@/server/domain/review-scoring";
import { auditionReviewAdminReopenEligibility } from "@/server/domain/score-reopen-policy";
import { AdminDeleteForm } from "@/components/admin/delete-form";
import { deleteSubmissionAction } from "@/server/actions/admin-delete-actions";
import { getProductionCompetition } from "@/server/services/competition-service";
import { resolveReviewSubmissionLimit } from "@/server/domain/review-scoring";
import { SubmissionReviewLimitForm } from "@/components/admin/submission-review-limit-form";
import { SubmissionReviewsPanel } from "@/components/admin/submission-reviews-panel";
import { SubmissionDetailPanel } from "@/components/admin/submission-detail-panel";
import { parseAuditionContent, resolveAuditionContentSnapshot } from "@/config/audition-content";
import { buildRegistrationMembers } from "@/lib/registration-members";
import { buildSubmissionContentView } from "@/lib/submission-content";
import { formatFileSize } from "@/lib/format-file-size";
import { AuditionHoldForm } from "@/components/admin/audition-hold-form";
import { AdminSubmissionDownloadButton } from "@/components/admin/admin-submission-download";
import { isAdminSubmissionExportEligible } from "@/server/domain/admin-submission-export";
import { toAuditionSubmissionCode } from "@/server/domain/audition-submission-code";
import { SubmissionDeadlineOverridePanel } from "@/components/admin/submission-deadline-override-panel";
import { findLatestSubmissionDeadlineOverride } from "@/server/services/submission-deadline-service";

type SubmissionVersionAssetKeys = {
  introVideoAssetId: string | null;
  supportingDocumentAssetId: string | null;
  sourceArchiveAssetId: string | null;
  promptLogAssetId: string | null;
};

const ASSET_FIELDS: Array<{ idKey: keyof SubmissionVersionAssetKeys; label: string }> = [
  { idKey: "introVideoAssetId", label: "Video giới thiệu (tệp)" },
  { idKey: "supportingDocumentAssetId", label: "Tài liệu hỗ trợ" },
  { idKey: "sourceArchiveAssetId", label: "Mã nguồn / archive" },
  { idKey: "promptLogAssetId", label: "Prompt log" },
];

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const adminUser = await requirePermission("submission:manage");
  const canReopenScores = hasPermission(adminUser.roles as Role[], "score:reopen");
  const { id } = await params;
  const competition = await getProductionCompetition();
  const item = await prisma.submission.findUnique({
    where: { id },
    include: {
      currentVersion: true,
      registration: {
        include: {
          team: {
            include: {
              members: {
                include: { user: { include: { profile: true } } },
              },
            },
          },
          owner: { include: { profile: true } },
        },
      },
      reviews: {
        include: {
          reviewer: { select: { email: true, name: true } },
          rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
          reviews: {
            include: { items: true },
            orderBy: { attemptNumber: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!item || item.deletedAt) notFound();

  const auditionResultsPublished =
    (await prisma.selectionSnapshot.count({
      where: { competitionId: item.competitionId, publishedAt: { not: null } },
    })) > 0;

  const version = item.currentVersion;
  const competitionDefault = competition?.settings.reviewSubmissionLimit ?? 1;
  const effectiveLimit = resolveReviewSubmissionLimit(item.reviewSubmissionLimit, competitionDefault);

  const assetIdEntries = version
    ? ASSET_FIELDS.flatMap(({ idKey, label }) => {
        const assetId = version[idKey];
        return assetId ? [{ assetId, label }] : [];
      })
    : [];
  const assets = assetIdEntries.length
    ? await prisma.fileAsset.findMany({
        where: { id: { in: assetIdEntries.map((entry) => entry.assetId) } },
      })
    : [];
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));
  const assetViews = assetIdEntries.map(({ assetId, label }) => {
    const asset = assetMap.get(assetId);
    const baseHref = `/api/admin/submissions/${item.id}/assets/${assetId}`;
    if (!asset) {
      return {
        label,
        filename: "—",
        contentType: "—",
        sizeLabel: "—",
        openHref: null,
        downloadHref: null,
        missing: true,
      };
    }
    return {
      label,
      filename: asset.originalFilename,
      contentType: asset.contentType,
      sizeLabel: formatFileSize(asset.sizeBytes),
      openHref: `${baseHref}?disposition=inline`,
      downloadHref: baseHref,
      missing: false,
    };
  });

  const auditionContent = parseAuditionContent(competition?.settings.auditionContent);
  const auditionSnapshot = resolveAuditionContentSnapshot(
    auditionContent,
    version?.auditionContentRevision,
  );
  const contentView = buildSubmissionContentView(version, auditionSnapshot.form);
  const linkFields = [
    ...contentView.links,
    ...(version?.designOrSlideUrl
      ? [{ label: "URL slide / thiết kế", href: version.designOrSlideUrl }]
      : []),
  ];

  const reviewAssignments = item.reviews.map((assignment) => {
    const reopen = auditionReviewAdminReopenEligibility({
      hasPermission: canReopenScores,
      assignmentStatus: assignment.status,
      hasActiveDraft: Boolean(getActiveDraftReview(assignment.reviews)),
      hasSubmittedAttempt: Boolean(getLatestSubmittedReview(assignment.reviews)),
      auditionResultsPublished,
    });
    return {
    id: assignment.id,
    reviewerLabel: assignment.reviewer.name
      ? `${assignment.reviewer.name} — ${assignment.reviewer.email}`
      : assignment.reviewer.email,
    status: assignment.status,
    submittedAttemptCount: assignment.submittedAttemptCount,
    submissionLimit: resolveReviewSubmissionLimit(item.reviewSubmissionLimit, competitionDefault),
    canAdminReopen: reopen.canAdminReopen,
    reopenBlockReason: reopen.reopenBlockReason,
    criteria: assignment.rubric.criteria.map((criterion) => ({
      id: criterion.id,
      titleVi: criterion.titleVi,
      weight: criterion.weight.toString(),
    })),
    attempts: assignment.reviews.map((attempt) => ({
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      overallComment: attempt.overallComment,
      totalNormalized: attempt.totalNormalized.toString(),
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      items: attempt.items.map((score) => ({
        criterionId: score.criterionId,
        rawScore: score.rawScore.toString(),
        comment: score.comment,
      })),
    })),
  };
  });

  const override = await findLatestSubmissionDeadlineOverride({
    submissionId: item.id,
    registrationId: item.registration.id,
  });

  const canDownloadFiles = isAdminSubmissionExportEligible({
    status: item.status,
    deletedAt: item.deletedAt,
    currentVersionId: item.currentVersionId,
    registrationStatus: item.registration.status,
  });

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href="/admin/submissions" className="text-slate-600 underline">
          ← Danh sách bài nộp
        </Link>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-3xl">{version?.submissionTitle || "Bài Audition"}</h1>
        {canDownloadFiles ? (
          <AdminSubmissionDownloadButton
            href={`/api/admin/submissions/${item.id}/download`}
            label="Tải bài nộp"
            busyLabel="Đang chuẩn bị file tải…"
            variant="default"
            size="default"
          />
        ) : null}
      </div>

      <SubmissionDetailPanel
        data={{
          submissionId: item.id,
          submissionCode: toAuditionSubmissionCode(item.id),
          registrationId: item.registration.id,
          registrationCode: item.registration.code,
          registrationType: item.registration.type,
          registrationStatus: item.registration.status,
          teamName: item.registration.team?.teamName ?? null,
          teamCode: item.registration.team?.teamCode ?? null,
          status: item.status,
          submittedAt: item.submittedAt?.toISOString() ?? null,
          lastAutosavedAt: item.lastAutosavedAt?.toISOString() ?? null,
          versionNumber: version?.versionNumber ?? null,
          members: buildRegistrationMembers(item.registration),
          fields: contentView.fields,
          links: linkFields,
          assets: assetViews,
          flags: contentView.flags,
        }}
      />

      <Card>
        <h2 className="font-semibold">Hạn nộp Audition</h2>
        <p className="mt-1 text-sm text-slate-600">
          Gia hạn riêng chỉ áp dụng cho đội này. Bài đã SUBMITTED vẫn immutable; gia hạn chỉ giúp DRAFT/NEEDS_UPDATE nộp
          lại.
        </p>
        <div className="mt-4">
          <SubmissionDeadlineOverridePanel
            submissionId={item.id}
            globalCloseAtIso={competition?.settings.submissionCloseAt ?? null}
            overrideCloseAtIso={override?.newDeadline.toISOString() ?? null}
          />
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Giữ bài / loại khỏi xếp hạng</h2>
        <p className="mt-1 text-sm text-slate-600">
          {item.registration.status === "INELIGIBLE"
            ? "Bài đang không tham gia xếp hạng và phân công. Phiếu chấm vẫn được giữ."
            : "Đánh dấu bài cần xác minh hoặc không hợp lệ. Điểm và lịch sử chấm không bị xóa."}
        </p>
        <AuditionHoldForm submissionId={item.id} held={item.registration.status === "INELIGIBLE"} />
      </Card>

      <Card>
        <h2 className="font-semibold">Giới hạn lượt nộp đánh giá</h2>
        <p className="mt-1 text-sm text-slate-600">
          Cài đặt riêng cho bài này. Mỗi reviewer chỉ được nộp tối đa số lượt bạn đặt (lưu nháp không tính).
        </p>
        <div className="mt-4">
          <SubmissionReviewLimitForm
            submissionId={item.id}
            submissionLimit={item.reviewSubmissionLimit}
            competitionDefault={competitionDefault}
            effectiveLimit={effectiveLimit}
          />
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Phiếu chấm của reviewer</h2>
        <p className="mt-1 text-sm text-slate-600">
          Điểm từng tiêu chí, nhận xét và lịch sử các lần nộp. Điểm tổng hợp dùng lượt SUBMITTED mới nhất của mỗi
          reviewer.
        </p>
        <div className="mt-4">
          <SubmissionReviewsPanel assignments={reviewAssignments} submissionId={item.id} />
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Xóa bài nộp</h2>
        <p className="mt-1 text-sm text-slate-600">
          Ẩn bài (WITHDRAWN). Đội có thể nộp lại. Review đã chấm được giữ trong hệ thống.
        </p>
        <div className="mt-4">
          <AdminDeleteForm
            idPrefix={`sub-${item.id}`}
            action={deleteSubmissionAction}
            hidden={{ submissionId: item.id }}
            warning="Không hiện trên danh sách Audition nữa."
            submitLabel="Xóa bài nộp"
          />
        </div>
      </Card>
    </div>
  );
}
