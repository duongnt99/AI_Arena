"use client";

import { useMemo, useState } from "react";
import { Input, Label } from "@/components/ui/form";
import {
  formatDurationPreview,
  parseFinalsDurationInput,
  secondsToDurationInput,
} from "@/server/domain/finals-timer-duration";

export function FinalsDurationField({
  id,
  name,
  label,
  defaultSeconds,
  hint,
}: {
  id: string;
  name: string;
  label: string;
  defaultSeconds: number;
  hint?: string;
}) {
  const [value, setValue] = useState(() => secondsToDurationInput(defaultSeconds));
  const [error, setError] = useState<string | null>(null);

  const previewSeconds = useMemo(() => {
    try {
      return parseFinalsDurationInput(value, label);
    } catch {
      return null;
    }
  }, [value, label]);

  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        onBlur={() => {
          try {
            parseFinalsDurationInput(value, label);
            setError(null);
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Giá trị không hợp lệ.");
          }
        }}
        placeholder="45:00 hoặc 45"
        className="mt-1 max-w-xs font-mono tabular-nums"
        autoComplete="off"
        inputMode="numeric"
      />
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
      {previewSeconds != null ? (
        <p className="mt-1 text-xs text-slate-500">
          Xem trước: {formatDurationPreview(previewSeconds)} ({previewSeconds} giây)
        </p>
      ) : null}
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}
