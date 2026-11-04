"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setAuditionReviewLockAction } from "@/server/actions/admin-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

export function AuditionReviewLockForm({ reviewEnabled }: { reviewEnabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const nextEnabled = !reviewEnabled;

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        formData.set("enabled", nextEnabled ? "true" : "false");
        startTransition(async () => {
          const result = await setAuditionReviewLockAction(formData);
          setMessage(result.message);
          if (result.ok) router.refresh();
        });
      }}
    >
      <div className="min-w-64 flex-1">
        <Input name="reason" required minLength={3} placeholder="Lý do khóa hoặc mở lại" />
      </div>
      <Button type="submit" variant={reviewEnabled ? "outline" : "primary"} disabled={pending}>
        {pending ? "Đang lưu…" : reviewEnabled ? "Khóa chấm Audition" : "Mở lại chấm Audition"}
      </Button>
      {message ? <p className="w-full text-sm text-slate-600">{message}</p> : null}
    </form>
  );
}
