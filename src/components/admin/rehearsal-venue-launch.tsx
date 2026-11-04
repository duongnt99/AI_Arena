import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/form";

export function RehearsalVenueLaunch({
  runId,
  currentMatchCode,
}: {
  runId: string;
  currentMatchCode: string | null;
}) {
  const venueHref = `/admin/finals-rehearsal/${runId}/venue`;
  return (
    <Card className="border-2 border-amber-400 bg-amber-50/90">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-amber-900">REHEARSAL — màn hình LED</p>
          <p className="mt-1 text-sm text-amber-950">
            Không dùng <code className="rounded bg-white/80 px-1">/stage/venue</code> khi diễn tập — trang đó chỉ
            theo cuộc thi <strong>Production</strong>.
            {currentMatchCode ? (
              <> Session hiện tại: <strong>{currentMatchCode}</strong>.</>
            ) : (
              <> Chưa có session current — mở vòng (Open round) trước.</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="accent" size="lg">
            <Link href={venueHref} target="_blank" rel="noopener noreferrer">
              Mở màn hình Venue (Rehearsal)
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={venueHref}>Mở trong tab này</Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}
