import { Card } from "@/components/ui/form";
import { PublicScoresToggle } from "@/components/admin/public-scores-toggle";
import { VenueThumbnailsToggle } from "@/components/admin/venue-thumbnails-toggle";
import { GroupRankingLeaderboard } from "@/components/admin/group-ranking-leaderboard";
import { GroupRankingSessionOps } from "@/components/admin/group-ranking-session-ops";
import { InitializeGroupRankingForm } from "@/components/admin/finals-session-forms";
import type { getFinalsControlRoomData } from "@/server/services/final-session-admin-service";

type ControlRoomData = Awaited<ReturnType<typeof getFinalsControlRoomData>>;

export function FinalsControlRoom({
  data,
  judges,
  manHinhHref = "/admin/bracket",
  sessionDetailHrefPrefix = "/admin/bracket",
  canManageBracket = true,
  rehearsalRunId,
}: {
  data: ControlRoomData;
  judges: Array<{ id: string; label: string }>;
  manHinhHref?: string;
  sessionDetailHrefPrefix?: string;
  canManageBracket?: boolean;
  rehearsalRunId?: string;
}) {
  const lockedRubric = data.settings.finalsLockedRubricId
    ? `Rubric khóa: v${data.settings.finalsLockedRubricVersionNumber ?? "?"}`
    : "Chưa khóa rubric";

  if (!data.hasGroupRanking) {
    return (
      <Card>
        <h2 className="font-semibold">Khởi tạo Điều hành Vòng Chung kết</h2>
        {canManageBracket ? (
          <div className="mt-3">
            <InitializeGroupRankingForm />
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">Chưa khởi tạo session — liên hệ Admin.</p>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {canManageBracket ? (
        <PublicScoresToggle
          enabled={data.settings.publicScoresEnabled}
          scope={rehearsalRunId ? { type: "rehearsal", runId: rehearsalRunId } : { type: "production" }}
          title="Hiển thị điểm trên Live Arena"
          descriptionWhenOff="Khi bật, Live Arena hiển thị điểm số cho vòng đã PUBLISHED. Vòng FINALIZED hoặc chưa publish vẫn không lộ điểm."
          descriptionWhenOn="Live Arena đang hiển thị điểm số (chỉ khi vòng đã PUBLISHED)."
        />
      ) : null}
      {canManageBracket ? (
        <VenueThumbnailsToggle
          enabled={data.settings.venueScreenThumbnailsEnabled}
          scope={rehearsalRunId ? { type: "rehearsal", runId: rehearsalRunId } : { type: "production" }}
        />
      ) : null}
      <Card>
        <p className="text-sm text-slate-600">{lockedRubric}</p>
      </Card>
      {data.sessions.map(
        (
          { session, judgesSubmitted, judgesAssigned, judgesConfiguredMin, judgesRequired, leaderboard },
          index,
        ) => {
        const nextSession = data.sessions[index + 1]?.session;
        return (
          <div key={session.id} className="space-y-4">
            <GroupRankingSessionOps
              session={session}
              judges={judges}
              judgesSubmitted={judgesSubmitted}
              judgesAssigned={judgesAssigned}
              judgesConfiguredMin={judgesConfiguredMin}
              judgesRequired={judgesRequired}
              judgingComplete={leaderboard?.judgingComplete ?? false}
              canManageBracket={canManageBracket}
              challenges={data.challenges}
              manHinhHref={`${manHinhHref}`.includes("finals-rehearsal")
                ? manHinhHref
                : `/admin/bracket/${session.id}/man-hinh`}
              sessionDetailHref={`${sessionDetailHrefPrefix}/${session.id}`}
              nextSessionId={nextSession?.id}
              nextSessionLabel={nextSession?.round.displayName}
              cutoffTie={leaderboard?.cutoffTie ?? null}
              verdictTeamLabels={Object.fromEntries(
                session.participants.map((p) => [p.finalistId, p.finalist.displayName]),
              )}
            />
            {leaderboard ? (
              <GroupRankingLeaderboard
                matchId={session.id}
                matchCode={leaderboard.matchCode}
                qualificationCount={leaderboard.qualificationCount}
                judgingComplete={leaderboard.judgingComplete}
                needsVerdict={leaderboard.needsVerdict}
                rows={leaderboard.rows}
                showAdminLink={false}
                cutoffTie={leaderboard.cutoffTie}
                tieBreakLabel={leaderboard.tieBreakCode}
                resultStatus={leaderboard.resultStatus}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
