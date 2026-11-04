"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { isSelectableInstitution } from "@/server/domain/institution-normalization";
import {
  assignRegistrationInstitutionAction,
  type ManualInstitutionActionState,
} from "@/server/actions/institution-normalization-actions";

const idle: ManualInstitutionActionState = { ok: true, message: "" };

type InstitutionOption = {
  id: string;
  code: string;
  name: string;
  label: string;
};

export function ManualInstitutionForm({
  registrationId,
  currentLabel,
}: {
  registrationId: string;
  currentLabel: string;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(assignRegistrationInstitutionAction, idle);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<InstitutionOption[]>([]);
  const [selected, setSelected] = useState<InstitutionOption | null>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!state.message) return;
    if (state.ok) router.refresh();
  }, [router, state.message, state.ok]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      params.set("limit", "20");
      const response = await fetch(`/api/institutions/search?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!response.ok) return;
      const data = (await response.json()) as { items: InstitutionOption[] };
      setOptions(data.items);
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [query]);

  const choices = useMemo(
    () => options.filter((option) => isSelectableInstitution(option.code, option.name)),
    [options],
  );
  const ready = Boolean(selected && reason.trim());

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="registrationId" value={registrationId} />
      <input type="hidden" name="institutionId" value={selected?.id ?? ""} />
      <p className="text-sm text-slate-600">
        Hiện tại: <span className="font-medium text-slate-900">{currentLabel}</span>
      </p>
      <div>
        <Label htmlFor={`school-${registrationId}`}>Trường chuẩn</Label>
        <Input
          id={`school-${registrationId}`}
          value={selected ? selected.label : query}
          onChange={(event) => {
            setSelected(null);
            setQuery(event.target.value);
          }}
          placeholder="Tìm mã hoặc tên trường"
          autoComplete="off"
        />
        {choices.length > 0 && !selected ? (
          <ul className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white text-sm">
            {choices.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-slate-50"
                  onClick={() => {
                    setSelected(option);
                    setQuery("");
                  }}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {selected ? (
        <p className="text-sm">
          Đổi thành: <span className="font-medium">{selected.label}</span>
        </p>
      ) : null}
      <div>
        <Label htmlFor={`reason-${registrationId}`}>Lý do</Label>
        <Textarea
          id={`reason-${registrationId}`}
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
          className="min-h-20"
        />
      </div>
      <Button type="submit" disabled={pending || !ready}>
        {pending ? "Đang ghi…" : "Xác nhận"}
      </Button>
      {state.message ? <p className="text-sm text-slate-700">{state.message}</p> : null}
    </form>
  );
}
