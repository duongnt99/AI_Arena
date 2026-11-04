export type PersistedJudgeGuardAction = "start_judging" | "finalize";

export function assertPersistedJudgesMeetMinimum(params: {
  persistedAssignmentCount: number;
  configuredMinimum: number;
  action: PersistedJudgeGuardAction;
}): void {
  const minimum = Math.max(1, params.configuredMinimum);
  if (params.persistedAssignmentCount === 0) {
    throw new Error(
      params.action === "start_judging"
        ? 'Chưa gán BGK. Bấm "Gán BGK" và lưu trước khi Start judging.'
        : "Chưa gán giám khảo cho session.",
    );
  }
  if (params.persistedAssignmentCount < minimum) {
    throw new Error(
      `Cần ít nhất ${minimum} BGK đã gán trong hệ thống (hiện có ${params.persistedAssignmentCount}).`,
    );
  }
}

export function canStartGroupSessionJudging(params: {
  persistedAssignmentCount: number;
  configuredMinimum: number;
}): boolean {
  try {
    assertPersistedJudgesMeetMinimum({
      persistedAssignmentCount: params.persistedAssignmentCount,
      configuredMinimum: params.configuredMinimum,
      action: "start_judging",
    });
    return true;
  } catch {
    return false;
  }
}

export function startGroupSessionJudgingDisabledReason(params: {
  persistedAssignmentCount: number;
  configuredMinimum: number;
}): string | null {
  try {
    assertPersistedJudgesMeetMinimum({
      persistedAssignmentCount: params.persistedAssignmentCount,
      configuredMinimum: params.configuredMinimum,
      action: "start_judging",
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Chưa đủ BGK đã gán.";
  }
}
