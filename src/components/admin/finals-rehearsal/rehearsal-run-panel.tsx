"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/form";
import {
  createRehearsalRunAction,
  deleteRehearsalRunAction,
  previewRehearsalCleanupAction,
} from "@/server/actions/finals-rehearsal-actions";
import type { FinalsRehearsalCredential } from "@/types/finals-rehearsal";

export function CreateRehearsalRunButton() {
  const [pending, startTransition] = useTransition();
  const [credentials, setCredentials] = useState<FinalsRehearsalCredential[] | null>(null);
  const [runId, setRunId] = useState<string | null>(null);

  return (
    <Card className="space-y-4">
      <h2 className="font-semibold">Tạo rehearsal 8 đội</h2>
      <p className="text-sm text-slate-600">
        Tạo Competition riêng <code>isRehearsal=true</code>, 8 đội × 2 thành viên, 3 BGK test, 3 session GROUP_RANKING.
        Không gửi email.
      </p>
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await createRehearsalRunAction();
            setRunId(result.runId);
            setCredentials(result.credentials);
          })
        }
      >
        {pending ? "Đang tạo…" : "Tạo rehearsal 8 đội"}
      </Button>
      {runId ? (
        <p className="text-sm">
          Run: <Link href={`/admin/finals-rehearsal/${runId}`} className="font-medium underline">{runId}</Link>
        </p>
      ) : null}
      {credentials ? (
        <div className="overflow-x-auto rounded-xl border bg-slate-50 p-3 text-xs">
          <p className="mb-2 font-semibold">Credentials (chỉ hiển thị sau khi tạo — copy ngay):</p>
          <table className="min-w-[640px] w-full">
            <thead>
              <tr className="text-left text-slate-600">
                <th className="p-1">Label</th>
                <th className="p-1">Role</th>
                <th className="p-1">Email</th>
                <th className="p-1">Password</th>
              </tr>
            </thead>
            <tbody>
              {credentials.map((row) => (
                <tr key={row.email} className="border-t">
                  <td className="p-1">{row.label}</td>
                  <td className="p-1">{row.role}</td>
                  <td className="p-1 font-mono">{row.email}</td>
                  <td className="p-1 font-mono">{row.password}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Card>
  );
}

export function RehearsalCleanupPanel({ runId }: { runId: string }) {
  const [pending, startTransition] = useTransition();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <Card className="space-y-3 border-red-200">
      <h2 className="font-semibold text-red-800">Xóa toàn bộ rehearsal</h2>
      <p className="text-sm text-slate-600">Chỉ xóa entity IDs trong manifest của run. Không ảnh hưởng production.</p>
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await previewRehearsalCleanupAction(runId);
            setCounts(result.counts as Record<string, number>);
          })
        }
      >
        Dry-run counts
      </Button>
      {counts ? (
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-white">
          {JSON.stringify(counts, null, 2)}
        </pre>
      ) : null}
      <input
        className="h-11 w-full max-w-md rounded-xl border px-3 font-mono text-sm"
        placeholder='Nhập DELETE REHEARSAL'
        value={confirmation}
        onChange={(e) => setConfirmation(e.target.value)}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button
        type="button"
        variant="destructive"
        disabled={pending || confirmation !== "DELETE REHEARSAL"}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            try {
              await deleteRehearsalRunAction(runId, confirmation);
              window.location.href = "/admin/finals-rehearsal";
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Không xóa được rehearsal.");
            }
          })
        }
      >
        Xóa toàn bộ rehearsal
      </Button>
    </Card>
  );
}
