import { requireAnyRole } from "@/lib/auth/guards";
import { WorkspaceSessionBar } from "@/components/workspace/session-bar";
import { workspaceHomesForRoles } from "@/server/domain/permissions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireAnyRole(["REVIEWER", "ADMIN", "SUPER_ADMIN"]);
  const otherWorkspaces = workspaceHomesForRoles(user.roles).filter((item) => item.path !== "/reviewer");
  return (
    <div className="min-h-screen bg-slate-50">
      <WorkspaceSessionBar
        title="Reviewer"
        email={user.email}
        homeHref="/reviewer"
        otherWorkspaces={otherWorkspaces}
        showChangePassword={user.roles.includes("REVIEWER")}
      />
      {children}
    </div>
  );
}
