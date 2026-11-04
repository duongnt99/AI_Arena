"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { FinalFormatStage, LandingFinalFormat } from "@/config/landing-final-format";
import {
  FINAL_FORMAT_ACCENT_KEYS,
  FINAL_FORMAT_ICON_KEYS,
  createEmptyFinalFormatStage,
} from "@/config/landing-final-format";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import {
  saveLandingFinalFormatAction,
  type ContentActionState,
} from "@/server/actions/content-actions";

const idle: ContentActionState = { ok: true, message: "" };

function Feedback({ state, pending }: { state: ContentActionState; pending: boolean }) {
  const router = useRouter();
  const refreshedFor = useRef("");

  useEffect(() => {
    if (!state.ok || !state.message || pending) return;
    if (refreshedFor.current === state.message) return;
    refreshedFor.current = state.message;
    router.refresh();
  }, [state.ok, state.message, pending, router]);

  if (pending) return <p className="text-sm text-slate-600">Đang lưu…</p>;
  if (!state.message) return null;
  return (
    <p className={state.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
      {state.message}
    </p>
  );
}

function StageEditor({
  stage,
  step,
  onChange,
  onRemove,
  canRemove,
}: {
  stage: FinalFormatStage;
  step: string;
  onChange: (stage: FinalFormatStage) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  return (
    <details className="rounded-2xl border border-slate-200 p-4" open>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-slate-900">
        <span>{step} — {stage.title || "Giai đoạn mới"}</span>
        {canRemove ? (
          <Button type="button" variant="outline" size="sm" onClick={(event) => { event.preventDefault(); onRemove(); }}>
            Xóa card
          </Button>
        ) : null}
      </summary>
      <div className="mt-4 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor={`${stage.id}-title`}>Tên giai đoạn</Label>
            <Input
              id={`${stage.id}-title`}
              value={stage.title}
              onChange={(event) => onChange({ ...stage, title: event.target.value })}
              className="mt-1"
              required
            />
          </div>
          <div>
            <Label htmlFor={`${stage.id}-subtitle`}>Phụ đề</Label>
            <Input
              id={`${stage.id}-subtitle`}
              value={stage.subtitle}
              onChange={(event) => onChange({ ...stage, subtitle: event.target.value })}
              className="mt-1"
            />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor={`${stage.id}-icon`}>Icon</Label>
            <select
              id={`${stage.id}-icon`}
              value={stage.icon ?? "eye"}
              onChange={(event) => onChange({ ...stage, icon: event.target.value as FinalFormatStage["icon"] })}
              className="mt-1 h-11 w-full rounded-xl border px-3"
            >
              {FINAL_FORMAT_ICON_KEYS.map((icon) => (
                <option key={icon} value={icon}>{icon}</option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor={`${stage.id}-accent`}>Màu nhấn</Label>
            <select
              id={`${stage.id}-accent`}
              value={stage.accent ?? "blue"}
              onChange={(event) => onChange({ ...stage, accent: event.target.value as FinalFormatStage["accent"] })}
              className="mt-1 h-11 w-full rounded-xl border px-3"
            >
              {FINAL_FORMAT_ACCENT_KEYS.map((accent) => (
                <option key={accent} value={accent}>{accent}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-semibold text-slate-900">Nội dung / bullet</p>
          {stage.items.map((item, index) => (
            <div key={`${stage.id}-item-${index}`} className="flex gap-2">
              <Textarea
                value={item.text}
                onChange={(event) => {
                  const nextItems = [...stage.items];
                  nextItems[index] = { text: event.target.value };
                  onChange({ ...stage, items: nextItems });
                }}
                className="min-h-20 flex-1"
                placeholder={`Nội dung ${index + 1}`}
                required
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={stage.items.length <= 1}
                onClick={() =>
                  onChange({
                    ...stage,
                    items: stage.items.filter((_, itemIndex) => itemIndex !== index),
                  })
                }
              >
                Xóa
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...stage, items: [...stage.items, { text: "" }] })}
          >
            + Thêm bullet
          </Button>
        </div>
      </div>
    </details>
  );
}

export function LandingFinalFormatAdminForm({ content }: { content: LandingFinalFormat }) {
  const [state, action, pending] = useActionState(saveLandingFinalFormatAction, idle);
  const [draft, setDraft] = useState(content);

  const moveStage = (index: number, direction: -1 | 1) => {
    const next = [...draft.stages];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    setDraft({ ...draft, stages: next });
  };

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="finalFormatJson" value={JSON.stringify(draft)} readOnly />

      <div>
        <Label htmlFor="final-format-title">Tiêu đề section</Label>
        <Input
          id="final-format-title"
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          className="mt-1"
          required
        />
      </div>

      <div>
        <Label htmlFor="final-format-title-link">Link tiêu đề Thể thức vòng chung kết (tùy chọn)</Label>
        <Input
          id="final-format-title-link"
          type="url"
          value={draft.titleLink ?? ""}
          onChange={(event) => setDraft({ ...draft, titleLink: event.target.value })}
          placeholder="https://..."
          className="mt-1"
        />
        <p className="mt-1 text-xs text-slate-500">Để trống nếu không muốn tiêu đề có thể bấm.</p>
      </div>

      {draft.stages.map((stage, index) => (
        <div key={stage.id} className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => moveStage(index, -1)}>
              ↑ Lên
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={index === draft.stages.length - 1}
              onClick={() => moveStage(index, 1)}
            >
              ↓ Xuống
            </Button>
          </div>
          <StageEditor
            stage={stage}
            step={String(index + 1).padStart(2, "0")}
            canRemove={draft.stages.length > 1}
            onChange={(nextStage) => {
              const nextStages = [...draft.stages];
              nextStages[index] = nextStage;
              setDraft({ ...draft, stages: nextStages });
            }}
            onRemove={() => {
              setDraft({ ...draft, stages: draft.stages.filter((_, i) => i !== index) });
            }}
          />
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        disabled={draft.stages.length >= 9}
        onClick={() => setDraft({ ...draft, stages: [...draft.stages, createEmptyFinalFormatStage(draft.stages.length)] })}
      >
        + Thêm card giai đoạn
      </Button>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu thay đổi"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setDraft(content)}>
          Hủy / khôi phục
        </Button>
      </div>

      <div>
        <Label htmlFor="final-format-reason">Lý do thay đổi (tùy chọn)</Label>
        <Input
          id="final-format-reason"
          name="reason"
          placeholder="Ví dụ: cập nhật thể thức vòng chung kết theo BTC"
          className="mt-1"
        />
      </div>

      <Feedback state={state} pending={pending} />
    </form>
  );
}
