"use client";

import { useActionState } from "react";
import { setAuditionHoldAction, type SubmissionAdminActionState } from "@/server/actions/admin-submission-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

const initial: SubmissionAdminActionState = { ok: true, message: "" };

export function AuditionHoldForm({
  submissionId,
  held,
}: {
  submissionId: string;
  held: boolean;
}) {
  const [state, action, pending] = useActionState(setAuditionHoldAction, initial);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="restore" value={held ? "true" : "false"} />
      <Input name="reason" required minLength={3} placeholder={held ? "Lý do khôi phục" : "Lý do loại / cần xác minh"} />
      <Button type="submit" variant={held ? "outline" : "destructive"} size="sm" disabled={pending}>
        {pending ? "Đang lưu…" : held ? "Đưa lại vào xếp hạng" : "Loại khỏi xếp hạng"}
      </Button>
      {state.message ? <p className="text-sm text-slate-600">{state.message}</p> : null}
    </form>
  );
}
