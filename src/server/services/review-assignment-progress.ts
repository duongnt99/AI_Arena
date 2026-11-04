type AssignmentLike = {
  status: string;
  submittedAttemptCount: number;
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>;
};

export function countSubmittedReviewAssignments(assignments: AssignmentLike[]): number {
  return assignments.filter((item) => item.submittedAttemptCount > 0).length;
}

export function assignmentProgressLabel(assigned: number, required: number, submitted: number): string {
  return `Gán ${assigned}/${required} · Nộp ${submitted}/${required}`;
}
