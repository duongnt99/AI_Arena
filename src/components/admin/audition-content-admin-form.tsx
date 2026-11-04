"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuditionContentSettings, AuditionFormFieldKey } from "@/config/audition-content";
import {
  AUDITION_FORM_FIELD_KEYS,
  AUDITION_FORM_GROUP_LABELS,
  clampFormFieldMaxLength,
  getDraftAuditionFormConfig,
} from "@/config/audition-content";
import { AuditionChallengeCard } from "@/components/audition/audition-challenge-card";
import { AuditionFormPreview } from "@/components/audition/audition-form-preview";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import {
  publishAuditionChallengeAction,
  saveAuditionContentAction,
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

function StringListEditor({
  label,
  namePrefix,
  items,
  onChange,
}: {
  label: string;
  namePrefix: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <fieldset className="rounded-xl border border-slate-200 p-4">
      <legend className="px-2 text-sm font-semibold text-slate-900">{label}</legend>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={`${namePrefix}-${index}`} className="flex gap-2">
            <Input
              name={`${namePrefix}${index}`}
              value={item}
              onChange={(event) => {
                const next = [...items];
                next[index] = event.target.value;
                onChange(next);
              }}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(items.filter((_, i) => i !== index))}
            >
              Xóa
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, ""])}>
          + Thêm
        </Button>
      </div>
    </fieldset>
  );
}

function FieldConfigEditor({
  fieldKey,
  config,
  onChange,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: {
  fieldKey: AuditionFormFieldKey;
  config: AuditionContentSettings["form"]["draft"][AuditionFormFieldKey];
  onChange: (next: AuditionContentSettings["form"]["draft"][AuditionFormFieldKey]) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const isCheckbox = fieldKey === "originalityDeclaration";
  return (
    <details className="rounded-xl border border-slate-200 p-4" open={false}>
      <summary className="cursor-pointer font-semibold text-slate-900">
        {config.label}
        <span className="ml-2 text-xs font-normal text-slate-500">({fieldKey})</span>
      </summary>
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!canMoveUp} onClick={onMoveUp}>
            ↑
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={!canMoveDown} onClick={onMoveDown}>
            ↓
          </Button>
        </div>
        <div>
          <Label htmlFor={`${fieldKey}-label`}>Tên câu hỏi</Label>
          <Input
            id={`${fieldKey}-label`}
            name={`field_${fieldKey}_label`}
            value={config.label}
            onChange={(event) => onChange({ ...config, label: event.target.value })}
            className="mt-1"
          />
        </div>
        {!isCheckbox ? (
          <>
            <div>
              <Label htmlFor={`${fieldKey}-helper`}>Mô tả / Hướng dẫn cho thí sinh</Label>
              <Textarea
                id={`${fieldKey}-helper`}
                name={`field_${fieldKey}_helperText`}
                value={config.helperText}
                onChange={(event) => onChange({ ...config, helperText: event.target.value })}
                className="mt-1 min-h-16"
                placeholder="Có thể để trống nếu không cần hiển thị hướng dẫn."
              />
            </div>
            <div>
              <Label htmlFor={`${fieldKey}-placeholder`}>Placeholder</Label>
              <Input
                id={`${fieldKey}-placeholder`}
                name={`field_${fieldKey}_placeholder`}
                value={config.placeholder}
                onChange={(event) => onChange({ ...config, placeholder: event.target.value })}
                className="mt-1"
                placeholder="Ví dụ ngắn hiển thị trong ô nhập khi chưa có nội dung."
              />
            </div>
            <div>
              <Label htmlFor={`${fieldKey}-maxLength`}>Giới hạn ký tự</Label>
              <Input
                id={`${fieldKey}-maxLength`}
                name={`field_${fieldKey}_maxLength`}
                type="number"
                min={1}
                value={config.maxLength}
                onChange={(event) =>
                  onChange({
                    ...config,
                    maxLength: clampFormFieldMaxLength(fieldKey, Number(event.target.value) || 1),
                  })
                }
                className="mt-1"
              />
            </div>
          </>
        ) : null}
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.required}
              onChange={(event) => onChange({ ...config, required: event.target.checked })}
            />
            Bắt buộc
          </label>
          <input type="hidden" name={`field_${fieldKey}_required`} value={config.required ? "on" : ""} />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.visible}
              onChange={(event) => onChange({ ...config, visible: event.target.checked })}
            />
            Hiển thị
          </label>
          <input type="hidden" name={`field_${fieldKey}_visible`} value={config.visible ? "on" : ""} />
        </div>
        <input type="hidden" name={`field_${fieldKey}_order`} value={config.order} />
        <input type="hidden" name={`field_${fieldKey}_group`} value={config.group} />
      </div>
    </details>
  );
}

export function AuditionContentAdminForm({ content }: { content: AuditionContentSettings }) {
  const [saveState, saveAction, savePending] = useActionState(saveAuditionContentAction, idle);
  const [publishState, publishAction, publishPending] = useActionState(publishAuditionChallengeAction, idle);

  const [draftChallenge, setDraftChallenge] = useState(content.challenge.draft);
  const [formConfig, setFormConfig] = useState(getDraftAuditionFormConfig(content));
  const [showPreview, setShowPreview] = useState(false);

  function moveField(key: AuditionFormFieldKey, direction: -1 | 1) {
    const group = formConfig[key].group;
    const siblings = AUDITION_FORM_FIELD_KEYS
      .filter((k) => formConfig[k].group === group)
      .sort((a, b) => formConfig[a].order - formConfig[b].order);
    const index = siblings.indexOf(key);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= siblings.length) return;
    const otherKey = siblings[targetIndex];
    const next = { ...formConfig };
    const currentOrder = next[key].order;
    next[key] = { ...next[key], order: next[otherKey].order };
    next[otherKey] = { ...next[otherKey], order: currentOrder };
    setFormConfig(next);
  }

  const groupedFields = AUDITION_FORM_FIELD_KEYS.reduce(
    (acc, key) => {
      const group = formConfig[key].group;
      acc[group] = [...(acc[group] ?? []), key];
      return acc;
    },
    {} as Record<string, AuditionFormFieldKey[]>,
  );

  for (const group of Object.keys(groupedFields)) {
    groupedFields[group].sort((a, b) => formConfig[a].order - formConfig[b].order);
  }

  return (
    <div className="space-y-8">
      <form action={saveAction} className="space-y-6">
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">A. Đề thi chung (bản nháp)</h3>
            <p className="mt-1 text-sm text-slate-600">
              Chỉnh sửa bản nháp trước khi công bố. Thí sinh chỉ thấy phiên bản đã công bố.
            </p>
          </div>

          <div>
            <Label htmlFor="challenge-title">Tên đề</Label>
            <Input
              id="challenge-title"
              name="challengeTitle"
              required
              value={draftChallenge.title}
              onChange={(event) => setDraftChallenge({ ...draftChallenge, title: event.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="challenge-context">Bối cảnh</Label>
            <Textarea
              id="challenge-context"
              name="challengeContext"
              required
              value={draftChallenge.context}
              onChange={(event) => setDraftChallenge({ ...draftChallenge, context: event.target.value })}
              className="mt-1 min-h-24"
            />
          </div>
          <div>
            <Label htmlFor="challenge-text">Thử thách</Label>
            <Textarea
              id="challenge-text"
              name="challengeText"
              required
              value={draftChallenge.challenge}
              onChange={(event) => setDraftChallenge({ ...draftChallenge, challenge: event.target.value })}
              className="mt-1 min-h-24"
            />
          </div>

          <StringListEditor
            label="Yêu cầu"
            namePrefix="challengeRequirement"
            items={draftChallenge.requirements}
            onChange={(items) => setDraftChallenge({ ...draftChallenge, requirements: items })}
          />
          <StringListEditor
            label="Bản demo cần cho phép người dùng"
            namePrefix="challengeDemoRequirement"
            items={draftChallenge.demoRequirements}
            onChange={(items) => setDraftChallenge({ ...draftChallenge, demoRequirements: items })}
          />
          <StringListEditor
            label="Có thể bổ sung"
            namePrefix="challengeOptionalIdea"
            items={draftChallenge.optionalIdeas}
            onChange={(items) => setDraftChallenge({ ...draftChallenge, optionalIdeas: items })}
          />
        </section>

        <section className="space-y-4 border-t border-slate-200 pt-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">B. Thiết lập form nộp bài (bản nháp)</h3>
            <p className="mt-1 text-sm text-slate-600">
              Cấu hình tên câu hỏi, mô tả/hướng dẫn và quy tắc bắt buộc. Khóa dữ liệu (database key) không thể đổi.
              Thí sinh chỉ nhận cấu hình đã công bố.
            </p>
            {content.revision ? (
              <p className="mt-1 text-xs text-slate-500">
                Revision đang công bố: {content.revision}
              </p>
            ) : null}
          </div>

          {Object.entries(groupedFields).map(([group, keys]) => (
            <div key={group} className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-800">
                {AUDITION_FORM_GROUP_LABELS[group as keyof typeof AUDITION_FORM_GROUP_LABELS]}
              </h4>
              {keys.map((key, index) => (
                <FieldConfigEditor
                  key={key}
                  fieldKey={key}
                  config={formConfig[key]}
                  onChange={(next) => setFormConfig({ ...formConfig, [key]: next })}
                  onMoveUp={() => moveField(key, -1)}
                  onMoveDown={() => moveField(key, 1)}
                  canMoveUp={index > 0}
                  canMoveDown={index < keys.length - 1}
                />
              ))}
            </div>
          ))}
        </section>

        <div>
          <Label htmlFor="audition-reason">Lý do thay đổi (tùy chọn)</Label>
          <Input id="audition-reason" name="reason" placeholder="Ví dụ: cập nhật đề Audition theo BTC" className="mt-1" />
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={savePending}>
            {savePending ? "Đang lưu…" : "Lưu bản nháp"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? "Ẩn xem trước" : "Xem trước form"}
          </Button>
        </div>
        <Feedback state={saveState} pending={savePending} />
      </form>

      <form
        action={publishAction}
        onSubmit={(event) => {
          const confirmed = window.confirm(
            "Bạn có chắc chắn muốn công bố đề thi và form nộp bài Audition cho thí sinh?",
          );
          if (!confirmed) {
            event.preventDefault();
          }
        }}
        className="rounded-xl border border-amber-200 bg-amber-50/50 p-4"
      >
        <h3 className="font-semibold text-slate-900">Công bố thay đổi</h3>
        <p className="mt-1 text-sm text-slate-600">
          Sao chép bản nháp hiện tại (đề thi + form nộp bài) sang phiên bản đang hiển thị cho thí sinh. Hãy lưu bản
          nháp trước khi công bố.
        </p>
        <Button type="submit" variant="primary" className="mt-3" disabled={publishPending}>
          {publishPending ? "Đang công bố…" : "Công bố thay đổi"}
        </Button>
        <Feedback state={publishState} pending={publishPending} />
      </form>

      {showPreview ? (
        <div className="space-y-6 border-t border-slate-200 pt-6">
          <h3 className="text-lg font-semibold text-slate-900">Xem trước</h3>
          <AuditionChallengeCard challenge={draftChallenge} />
          <AuditionFormPreview formConfig={formConfig} />
        </div>
      ) : null}
    </div>
  );
}
