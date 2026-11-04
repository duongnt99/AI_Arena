import type { Prisma } from "@prisma/client";

export type FinalRubricCandidate = {
  id: string;
  name: string;
  versionNumber: number;
  criteria: Array<{ code: string }>;
};

/** Test/drill rubrics (e.g. E2E decoy) must not become the canonical FINAL source. */
export function isDecoyFinalRubric(rubric: Pick<FinalRubricCandidate, "name" | "criteria">): boolean {
  if (rubric.name.toLowerCase().includes("decoy")) {
    return true;
  }
  const codes = rubric.criteria.map((criterion) => criterion.code.toUpperCase());
  return codes.length === 1 && codes[0] === "DECOY";
}

/**
 * Canonical FINAL rubric for finals init / rehearsal clone.
 * A) When lockedRubricId is set → that rubric (exact production lock).
 * B) Otherwise → highest-version active FINAL that is not a DECOY rubric.
 */
export function pickCanonicalFinalRubricSource(params: {
  lockedRubric: FinalRubricCandidate | null;
  activeFinalRubrics: FinalRubricCandidate[];
}): FinalRubricCandidate {
  if (params.lockedRubric) {
    return params.lockedRubric;
  }
  const sorted = [...params.activeFinalRubrics].sort(
    (left, right) => right.versionNumber - left.versionNumber,
  );
  const canonical = sorted.find((rubric) => !isDecoyFinalRubric(rubric));
  if (!canonical) {
    throw new Error(
      "Chưa có rubric FINAL hợp lệ (cần rubric FINAL đang active, không dùng rubric DECOY).",
    );
  }
  return canonical;
}

type RubricDb = Prisma.TransactionClient | typeof import("@/lib/db/prisma").prisma;

type RubricWithCriteria = Prisma.RubricGetPayload<{
  include: { criteria: true };
}>;

function toCandidate(rubric: RubricWithCriteria): FinalRubricCandidate {
  return {
    id: rubric.id,
    name: rubric.name,
    versionNumber: rubric.versionNumber,
    criteria: rubric.criteria,
  };
}

export async function loadCanonicalFinalRubricSource(
  competitionId: string,
  lockedRubricId: string | null,
  db: RubricDb,
): Promise<RubricWithCriteria> {
  const locked = lockedRubricId
    ? await db.rubric.findFirst({
        where: { id: lockedRubricId, competitionId, stage: "FINAL" },
        include: { criteria: { orderBy: { displayOrder: "asc" } } },
      })
    : null;
  if (lockedRubricId && !locked) {
    throw new Error("Không tìm thấy rubric FINAL đã khóa (finalsLockedRubricId).");
  }
  const activeFinalRubrics = locked
    ? []
    : await db.rubric.findMany({
        where: { competitionId, stage: "FINAL", isActive: true },
        include: { criteria: { orderBy: { displayOrder: "asc" } } },
      });
  const picked = pickCanonicalFinalRubricSource({
    lockedRubric: locked ? toCandidate(locked) : null,
    activeFinalRubrics: activeFinalRubrics.map(toCandidate),
  });
  if (locked?.id === picked.id) {
    return locked;
  }
  const active = activeFinalRubrics.find((rubric) => rubric.id === picked.id);
  if (!active) {
    throw new Error("Không tìm thấy rubric FINAL canonical sau khi resolve.");
  }
  return active;
}
