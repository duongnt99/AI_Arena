"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/form";
import { setVenueScreenThumbnailsEnabledAction } from "@/server/actions/admin-actions";
import { setRehearsalVenueScreenThumbnailsEnabledAction } from "@/server/actions/finals-rehearsal-actions";
import type { PublicScoresScope } from "@/components/admin/public-scores-toggle";

export function VenueThumbnailsToggle({
  enabled,
  scope = { type: "production" },
}: {
  enabled: boolean;
  scope?: PublicScoresScope;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const nextEnabled = !enabled;

  const confirm = () => {
    startTransition(async () => {
      const result =
        scope.type === "rehearsal"
          ? await setRehearsalVenueScreenThumbnailsEnabledAction(scope.runId, nextEnabled)
          : await setVenueScreenThumbnailsEnabledAction(nextEnabled);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      setOpen(false);
    });
  };

  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-semibold">Hiển thị thumbnail đội trên Venue</h2>
          <p className="mt-1 text-sm text-slate-600">
            {enabled
              ? "Venue hiển thị ảnh thumbnail mới nhất cho các đội không đang pitch/focus HD."
              : "Mặc định tắt — Venue chỉ hiển thị trạng thái, không tải thumbnail đội."}
          </p>
        </div>
        <AlertDialog.Root open={open} onOpenChange={setOpen}>
          <AlertDialog.Trigger asChild>
            <Button type="button" variant={enabled ? "outline" : "primary"} disabled={pending}>
              {enabled ? "Tắt thumbnail Venue" : "Bật thumbnail Venue"}
            </Button>
          </AlertDialog.Trigger>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
            <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <AlertDialog.Title className="text-lg font-semibold">
                {nextEnabled ? "Bật thumbnail trên Venue?" : "Tắt thumbnail trên Venue?"}
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-3 text-sm text-slate-600">
                {nextEnabled
                  ? "Các ô đội không focus sẽ hiển thị ảnh thumbnail cập nhật định kỳ. Luồng HD vẫn chỉ một WebRTC focus."
                  : "Venue sẽ không tải thumbnail đội; chỉ còn placeholder/trạng thái."}
              </AlertDialog.Description>
              <div className="mt-6 flex justify-end gap-2">
                <AlertDialog.Cancel asChild>
                  <Button type="button" variant="outline" disabled={pending}>Hủy</Button>
                </AlertDialog.Cancel>
                <Button type="button" onClick={(e) => { e.preventDefault(); confirm(); }} disabled={pending}>
                  Xác nhận
                </Button>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </div>
    </Card>
  );
}
