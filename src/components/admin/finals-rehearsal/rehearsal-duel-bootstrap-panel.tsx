"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/form";
import { bootstrapRehearsalDuelTopTwoAction } from "@/server/actions/finals-rehearsal-actions";

export function RehearsalDuelBootstrapPanel({
  runId,
  eligible,
}: {
  runId: string;
  eligible: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("Diễn tập Live Duel Top 2");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (eligible) return null;

  return (
    <Card className="border-2 border-amber-400 bg-amber-50/80" data-testid="rehearsal-duel-bootstrap">
      <h2 className="font-semibold text-amber-950">Chuẩn bị nhanh CK-V3 (chỉ Rehearsal)</h2>
      <p className="mt-2 text-sm text-amber-950">
        Đưa <strong>REHEARSAL Team 01</strong> và <strong>REHEARSAL Team 02</strong> (seed 1 &amp; 2) vào phiên CK-V3,
        đặt làm trận hiện tại và chuyển <strong>READY</strong> — không đụng production hay điểm CK-V1/CK-V2.
        Hoặc dùng quy trình publish đầy đủ ở Control Room nếu muốn diễn tập cả vòng loại.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-sm">
          Lý do (audit)
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="h-9" />
        </label>
        <Button
          type="button"
          variant="accent"
          disabled={pending || reason.trim().length < 3}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setMessage(null);
              try {
                const result = await bootstrapRehearsalDuelTopTwoAction(runId, reason.trim());
                setMessage(
                  `Đã gán ${result.teams.map((t) => t.displayName).join(" · ")}. Tải lại trang Live Duel.`,
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : "Không thể chuẩn bị CK-V3.");
              }
            })
          }
        >
          {pending ? "Đang xử lý…" : "Đặt Top 2 rehearsal vào CK-V3"}
        </Button>
      </div>
      {message ? <p className="mt-2 text-sm text-emerald-800">{message}</p> : null}
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </Card>
  );
}
