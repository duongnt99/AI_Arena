"use client";

import { Card } from "@/components/ui/form";

export function GroupRankingManHinhReadonlyControls({
  followPitchTeam,
  onFollowPitchTeamChange,
  pitchTeamLabel,
}: {
  followPitchTeam: boolean;
  onFollowPitchTeamChange: (value: boolean) => void;
  pitchTeamLabel: string;
}) {
  return (
    <Card>
      <h2 className="font-semibold">Theo dõi màn hình (chỉ xem)</h2>
      <p className="mt-1 text-sm text-slate-600">
        Bạn có thể chọn đội để xem HD trong tab này. Thao tác không thay đổi đội pitch trên sân khấu hay màn hình kỹ
        thuật.
      </p>
      <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={followPitchTeam}
          onChange={(event) => onFollowPitchTeamChange(event.target.checked)}
        />
        <span className="font-medium">Theo đội đang pitch</span>
        <span className="text-slate-500">(bật: luồng HD = đội pitch hiện tại)</span>
      </label>
      <p className="mt-3 text-sm font-medium">Đội pitch trên sân khấu: {pitchTeamLabel}</p>
    </Card>
  );
}
