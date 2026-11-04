import Link from "next/link";
import { Badge, Card } from "@/components/ui/form";
import type { JudgePortalAssignment } from "@/server/services/judge-portal-service";

function AssignmentCard({ item }: { item: JudgePortalAssignment }) {
  return (
    <Link href={`/judge/matches/${item.matchId}`}>
      <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">{item.headline}</p>
          <p className="text-sm text-slate-600">{item.roundName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {item.isCurrentFocus ? <Badge tone="blue">Vòng hiện tại</Badge> : null}
          <Badge tone={item.status === "SUBMITTED" ? "green" : "gold"}>
            {item.status === "SUBMITTED" ? "Đã nộp phiếu" : "Chưa nộp"}
          </Badge>
          {item.submittedAt ? (
            <span className="text-xs text-slate-500">
              {item.submittedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
            </span>
          ) : null}
        </div>
      </Card>
    </Link>
  );
}

export function JudgePortalHome({
  active,
  history,
}: {
  active: JudgePortalAssignment[];
  history: JudgePortalAssignment[];
}) {
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="display text-3xl">Giám khảo</h1>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">Đang cần chấm</h2>
        {active.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Không có session đang chờ chấm.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {active.map((item) => <AssignmentCard key={item.id} item={item} />)}
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Lịch sử chấm</h2>
        <p className="mt-1 text-sm text-slate-600">Các vòng đã nộp phiếu — chỉ xem, không sửa.</p>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Chưa có phiếu đã nộp.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {history.map((item) => <AssignmentCard key={item.id} item={item} />)}
          </div>
        )}
      </section>
    </div>
  );
}
