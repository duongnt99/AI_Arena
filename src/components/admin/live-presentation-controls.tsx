"use client";

import { requestLiveScreenFocusRefresh } from "@/lib/live-screen-focus-client";
import { recordLiveScreenBenchmarkMarker } from "@/lib/live-screen-benchmark-client";
import { useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/form";
import {
  setPresentationParticipantAction,
  stepPresentationParticipantAction,
} from "@/server/actions/live-screen-actions";

export function LivePresentationControls({
  matchId,
  teams,
  presentationParticipantId,
  followPitchTeam = true,
  onFollowPitchTeamChange,
  onPitchUpdated,
}: {
  matchId: string;
  teams: Array<{ id: string; label: string }>;
  presentationParticipantId: string | null;
  followPitchTeam?: boolean;
  onFollowPitchTeamChange?: (value: boolean) => void;
  onPitchUpdated?: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const current = teams.find((team) => team.id === presentationParticipantId);

  function afterPitchChange(result: { ok: boolean; message: string; traceId?: string; focusPushOk?: boolean }) {
    if (result.ok) {
      recordLiveScreenBenchmarkMarker("operator-pitch-action-ok", {
        traceId: result.traceId ?? null,
        focusPushOk: result.focusPushOk ?? null,
      });
      requestLiveScreenFocusRefresh(matchId);
      toast.success(result.message);
      onPitchUpdated?.();
    } else {
      toast.error(result.message);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Đội đang pitch / focus sân khấu</h2>
      <p className="mt-1 text-sm text-slate-600">
        Chọn đội đang thuyết trình. Venue và Overlay luôn theo đội pitch; màn HD trên trang này có thể tách khi tắt
        chế độ bên dưới.
      </p>
      <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={followPitchTeam}
          onChange={(event) => onFollowPitchTeamChange?.(event.target.checked)}
        />
        <span className="font-medium">Theo đội đang pitch</span>
        <span className="text-slate-500">(bật: luồng HD = đội pitch)</span>
      </label>
      <p className="mt-3 text-sm font-medium">{current?.label ?? "Chưa chọn"}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || teams.length === 0}
          onClick={() =>
            startTransition(async () => {
              afterPitchChange(await stepPresentationParticipantAction({ matchId, direction: -1 }));
            })
          }
        >
          <ChevronLeft className="h-4 w-4" /> Trước
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || teams.length === 0}
          onClick={() =>
            startTransition(async () => {
              afterPitchChange(await stepPresentationParticipantAction({ matchId, direction: 1 }));
            })
          }
        >
          Sau <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {teams.map((team) => (
          <Button
            key={team.id}
            type="button"
            size="sm"
            variant={team.id === presentationParticipantId ? "default" : "outline"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                afterPitchChange(
                  await setPresentationParticipantAction({
                    matchId,
                    matchParticipantId: team.id,
                  }),
                );
              })
            }
          >
            {team.label}
          </Button>
        ))}
      </div>
    </Card>
  );
}
