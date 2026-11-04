import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/guards";
import { mustBlockForPasswordChange } from "@/lib/auth/must-change-password";
import { hasWorkspaceAccess, type Role } from "@/server/domain/permissions";

export class ReviewerApiUnauthorizedError extends Error {
  constructor() {
    super("Unauthorized");
    this.name = "ReviewerApiUnauthorizedError";
  }
}

export class ReviewerApiForbiddenError extends Error {
  constructor() {
    super("Forbidden");
    this.name = "ReviewerApiForbiddenError";
  }
}

/** Reviewer export/import APIs: session user must hold REVIEWER role. */
export async function requireReviewerApiUser() {
  const user = await getSessionUser();
  if (!user?.id) {
    throw new ReviewerApiUnauthorizedError();
  }
  if (mustBlockForPasswordChange(user)) {
    throw new ReviewerApiForbiddenError();
  }
  const roles = user.roles as Role[];
  if (!hasWorkspaceAccess(roles)) {
    throw new ReviewerApiForbiddenError();
  }
  if (!roles.includes("REVIEWER")) {
    throw new ReviewerApiForbiddenError();
  }
  return user;
}

export function reviewerApiUnauthorizedResponse() {
  return NextResponse.json({ error: "Cần đăng nhập." }, { status: 401 });
}

export function reviewerApiForbiddenResponse() {
  return NextResponse.json({ error: "Không có quyền." }, { status: 403 });
}
