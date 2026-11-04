import { requireAnyRole } from "@/lib/auth/guards";
import type { Metadata } from "next";
import { JudgePortalHome } from "@/components/judge/judge-portal-home";
import { listJudgePortalAssignments } from "@/server/services/judge-portal-service";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page() {
  const user = await requireAnyRole(["JUDGE", "ADMIN", "SUPER_ADMIN"]);
  const judgeId = user.id;
  const { active, history } = await listJudgePortalAssignments(judgeId);
  return <JudgePortalHome active={active} history={history} />;
}
