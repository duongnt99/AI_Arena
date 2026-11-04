import { getProductionCompetition } from "@/server/services/competition-service";
import { listSubmissionDeadlineAuditLogs } from "@/server/services/submission-deadline-service";
import { CompetitionSettingsForm } from "@/components/admin/competition-settings-form";
import { requirePermission } from "@/lib/auth/guards";

export default async function Page() {
  await requirePermission("settings:read");
  const competition = await getProductionCompetition();
  if (!competition) {
    return (
      <div>
        <h1 className="display text-3xl">Cài đặt cuộc thi</h1>
        <p className="mt-4 text-sm text-slate-600">Chưa có cấu hình cuộc thi production.</p>
      </div>
    );
  }
  const auditRows = await listSubmissionDeadlineAuditLogs(competition.id, 8);
  const deadlineAuditRows = auditRows.map((row) => ({
    id: row.id,
    action: row.action,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    actorLabel: row.actor?.name || row.actor?.email || "—",
    after: (row.after as Record<string, unknown> | null) ?? null,
  }));

  return (
    <div>
      <h1 className="display text-3xl">Cài đặt cuộc thi</h1>
      <div className="mt-6">
        <CompetitionSettingsForm settings={competition.settings} deadlineAuditRows={deadlineAuditRows} />
      </div>
    </div>
  );
}
