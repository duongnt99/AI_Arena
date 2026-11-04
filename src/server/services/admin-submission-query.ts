import type { Prisma, SubmissionStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AUDITION_EXCLUDED_REGISTRATION_STATUSES } from "@/server/domain/audition-eligibility";
import { ADMIN_EXPORTABLE_SUBMISSION_STATUSES } from "@/server/domain/admin-submission-export";
import { getProductionCompetition } from "@/server/services/competition-service";

export const DEFAULT_SUBMISSION_PAGE_SIZE = 50;

export function buildAdminSubmissionWhere(params: {
  competitionId: string;
  status?: SubmissionStatus | "ALL";
  search?: string;
}): Prisma.SubmissionWhereInput {
  const where: Prisma.SubmissionWhereInput = {
    deletedAt: null,
    competitionId: params.competitionId,
  };
  if (params.status && params.status !== "ALL") {
    where.status = params.status;
  }
  const q = params.search?.trim();
  if (q) {
    where.OR = [
      { registration: { code: { contains: q, mode: "insensitive" } } },
      { currentVersion: { submissionTitle: { contains: q, mode: "insensitive" } } },
      { registration: { team: { teamName: { contains: q, mode: "insensitive" } } } },
      { registration: { owner: { name: { contains: q, mode: "insensitive" } } } },
      { registration: { owner: { email: { contains: q, mode: "insensitive" } } } },
    ];
  }
  return where;
}

export function buildAdminExportSubmissionWhere(params: {
  competitionId: string;
  status?: SubmissionStatus | "ALL";
  search?: string;
}): Prisma.SubmissionWhereInput {
  const where = buildAdminSubmissionWhere(params);
  if (params.status && params.status !== "ALL") {
    if (!ADMIN_EXPORTABLE_SUBMISSION_STATUSES.includes(params.status)) {
      where.status = { in: [] };
    }
  } else {
    where.status = { in: ADMIN_EXPORTABLE_SUBMISSION_STATUSES };
  }
  where.currentVersionId = { not: null };
  where.AND = [
    ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
    {
      registration: {
        status: { notIn: [...AUDITION_EXCLUDED_REGISTRATION_STATUSES] },
      },
    },
  ];
  return where;
}

const exportSubmissionInclude = {
  registration: {
    include: {
      team: true,
      owner: { include: { profile: { include: { institutionRef: true } } } },
    },
  },
  currentVersion: true,
} satisfies Prisma.SubmissionInclude;

export async function listAdminSubmissionsForExport(params: {
  competitionId: string;
  status?: SubmissionStatus | "ALL";
  search?: string;
}) {
  const where = buildAdminExportSubmissionWhere(params);
  return prisma.submission.findMany({
    where,
    include: exportSubmissionInclude,
    orderBy: [{ submittedAt: "desc" }, { updatedAt: "desc" }],
  });
}

export async function getSubmissionStatusCountsForCompetition(competitionId: string) {
  const rows = await prisma.submission.groupBy({
    by: ["status"],
    where: {
      deletedAt: null,
      competitionId,
    },
    _count: true,
  });
  const byStatus = Object.fromEntries(rows.map((row) => [row.status, row._count])) as Record<
    SubmissionStatus,
    number
  >;
  const total = rows.reduce((sum, row) => sum + row._count, 0);
  return { total, byStatus };
}

export async function getProductionSubmissionStatusCounts() {
  const competition = await getProductionCompetition();
  if (!competition) return { total: 0, byStatus: {} as Record<SubmissionStatus, number> };
  return getSubmissionStatusCountsForCompetition(competition.id);
}

export async function listAdminSubmissions(params: {
  competitionId: string;
  status?: SubmissionStatus | "ALL";
  search?: string;
  page: number;
  pageSize: number;
}) {
  const where = buildAdminSubmissionWhere(params);
  const skip = (params.page - 1) * params.pageSize;
  const [items, totalCount] = await Promise.all([
    prisma.submission.findMany({
      where,
      include: {
        registration: {
          include: {
            team: true,
            owner: { include: { profile: true } },
          },
        },
        currentVersion: true,
      },
      orderBy: { updatedAt: "desc" },
      skip,
      take: params.pageSize,
    }),
    prisma.submission.count({ where }),
  ]);
  return { items, totalCount, page: params.page, pageSize: params.pageSize };
}
