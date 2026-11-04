"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import type {
  AuditionChallenge,
  AuditionFormConfig,
  AuditionFormFieldKey,
  AuditionFormGroup,
} from "@/config/audition-content";
import {
  AUDITION_FORM_GROUP_LABELS,
  AUDITION_FORM_GROUP_ORDER,
  isAuditionCheckboxField,
  isAuditionTextInputField,
  isAuditionUrlField,
  sortFormFieldsByGroup,
} from "@/config/audition-content";
import { AuditionChallengeCard } from "@/components/audition/audition-challenge-card";
import {
  AuditionFieldDescription,
  AuditionFieldLabel,
} from "@/components/audition/audition-form-preview";
import { autosaveAuditionAction, submitAuditionAction } from "@/server/actions/participant-actions";
import { parseAuditionFormData } from "@/server/domain/audition-form";
import {
  SUBMISSION_URL_FORMAT_HINT,
  validateSubmissionRequiredFields,
} from "@/server/domain/submission-rules";
import { submissionStatusLabel } from "@/lib/status-labels";
import { formatDateTimeSeconds } from "@/lib/dates";
import type { SubmissionGatePhase } from "@/server/domain/submission-deadline";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";

const EDITABLE_FIELD_KEYS: AuditionFormFieldKey[] = [
  "submissionTitle",
  "targetUsers",
  "solutionSummary",
  "expectedImpact",
  "technicalApproach",
  "geminiUsageSummary",
  "promptingProcessSummary",
  "introVideoUrl",
  "deployedDemoUrl",
  "repositoryUrl",
  "geminiConversationShareUrl",
];

const LOCKED_STATUSES = new Set(["SUBMITTED", "LOCKED", "UNDER_REVIEW", "SCORED"]);

export type AuditionDeadlineParticipantInfo = {
  phase: SubmissionGatePhase;
  effectiveCloseAtIso: string | null;
  globalCloseAtIso: string | null;
  hasOverride: boolean;
  participantMutationsAllowed: boolean;
};

function participantPhaseLabel(phase: SubmissionGatePhase): string {
  switch (phase) {
    case "NOT_OPEN":
      return "Chưa mở";
    case "OPEN":
      return "Đang mở";
    case "CLOSED":
      return "Đã hết hạn";
  }
}

type AuditionFormSettings = {
  auditionVideoMode: "URL" | "UPLOAD" | "EITHER";
  auditionVideoRequired: boolean;
  demoUrlRequired: boolean;
  repositoryUrlRequired: boolean;
  documentUploadRequired: boolean;
  promptLogRequired: boolean;
};

function buildInitialFields(values: Record<string, string>): Record<AuditionFormFieldKey, string> {
  const fields: Partial<Record<AuditionFormFieldKey, string>> = {};
  for (const key of EDITABLE_FIELD_KEYS) {
    fields[key] = values[key] ?? "";
  }
  return fields as Record<AuditionFormFieldKey, string>;
}

function CharacterCounter({ value, maxLength }: { value: string; maxLength: number }) {
  if (maxLength <= 1) return null;
  return (
    <p className="mt-1 text-right text-xs text-slate-500">
      {value.length} / {maxLength}
    </p>
  );
}

export function AuditionForm({
  initialStatus,
  values,
  settings,
  challenge,
  formConfig,
  deadline,
}: {
  initialStatus: string;
  values: Record<string, string>;
  settings: AuditionFormSettings;
  challenge: AuditionChallenge;
  formConfig: AuditionFormConfig;
  deadline: AuditionDeadlineParticipantInfo;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [idempotencyKey] = useState(() => nanoid());
  const autosaveInFlight = useRef<Promise<unknown> | null>(null);

  const [status, setStatus] = useState(initialStatus);
  const [fields, setFields] = useState(() => buildInitialFields(values));
  const [saved, setSaved] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [originalityChecked, setOriginalityChecked] = useState(values.originalityDeclaration === "true");
  const [originalityError, setOriginalityError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const deadlineBlocksDraft =
    !deadline.participantMutationsAllowed && (status === "DRAFT" || status === "NEEDS_UPDATE");
  const isLocked = LOCKED_STATUSES.has(status) || isSubmitting || deadlineBlocksDraft;
  const originalityConfig = formConfig.originalityDeclaration;

  function setField(name: AuditionFormFieldKey, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  async function persistDraft(form: HTMLFormElement) {
    if (isLocked) return;
    const formData = new FormData(form);
    formData.set("idempotencyKey", idempotencyKey);
    const promise = autosaveAuditionAction(formData).then((result) => {
      if (!result.ok) {
        setErrorMessage(result.message ?? "Không lưu được bài nháp.");
        return;
      }
      if (!result.skipped) {
        setSaved("Đã lưu");
      }
    });
    autosaveInFlight.current = promise;
    try {
      await promise;
    } finally {
      if (autosaveInFlight.current === promise) {
        autosaveInFlight.current = null;
      }
    }
  }

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocked) return;

    const form = formRef.current ?? event.currentTarget;
    setErrorMessage(null);
    setOriginalityError(null);

    try {
      await persistDraft(form);
    } catch {
      // Keep local form state even if autosave fails.
    }

    if (originalityConfig.visible && originalityConfig.required && !originalityChecked) {
      setOriginalityError("Cần cam kết tính nguyên gốc của bài dự thi.");
      toast.error("Cần cam kết tính nguyên gốc của bài dự thi trước khi nộp.");
      return;
    }

    const formData = new FormData(form);
    const draft = parseAuditionFormData(formData);
    const validationErrors = validateSubmissionRequiredFields(draft, settings, formConfig);
    if (validationErrors.length > 0) {
      const originalityMsg = validationErrors.find((item) => item.includes("nguyên gốc"));
      if (originalityMsg) setOriginalityError(originalityMsg);
      setErrorMessage(validationErrors.join(" "));
      return;
    }

    setIsSubmitting(true);
    try {
      if (autosaveInFlight.current) {
        await autosaveInFlight.current;
      }
      formData.set("idempotencyKey", idempotencyKey);
      if (!formData.get("originalityDeclaration")) {
        formData.set("originalityDeclaration", "on");
      }
      const result = await submitAuditionAction(formData);
      if (result.ok) {
        setStatus("SUBMITTED");
        setSaved(null);
        toast.success("Bài dự thi đã được nộp thành công.");
        router.refresh();
        return;
      }
      setErrorMessage(result.message ?? "Nộp bài thất bại.");
    } catch {
      setErrorMessage("Nộp bài thất bại. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function renderField(key: AuditionFormFieldKey) {
    const config = formConfig[key];
    if (!config.visible || isAuditionCheckboxField(key)) return null;

    const required = config.required;
    const value = fields[key] ?? "";

    return (
      <div key={key}>
        <Label htmlFor={key} className="block">
          <AuditionFieldLabel label={config.label} required={required} />
        </Label>
        <AuditionFieldDescription helperText={config.helperText} />
        {isAuditionUrlField(key) || isAuditionTextInputField(key) ? (
          <Input
            id={key}
            name={key}
            type={isAuditionUrlField(key) ? "url" : "text"}
            inputMode={isAuditionUrlField(key) ? "url" : undefined}
            placeholder={
              config.placeholder ||
              (isAuditionUrlField(key) ? SUBMISSION_URL_FORMAT_HINT : undefined)
            }
            value={value}
            disabled={isLocked}
            maxLength={config.maxLength}
            className="mt-2"
            onChange={(event) => setField(key, event.target.value)}
            onBlur={(event) => {
              const form = event.currentTarget.form;
              if (!form || isLocked) return;
              void persistDraft(form);
            }}
          />
        ) : (
          <>
            <Textarea
              id={key}
              name={key}
              value={value}
              disabled={isLocked}
              maxLength={config.maxLength}
              className="mt-2"
              onChange={(event) => setField(key, event.target.value)}
              onBlur={(event) => {
                const form = event.currentTarget.form;
                if (!form || isLocked) return;
                void persistDraft(form);
              }}
            />
            <CharacterCounter value={value} maxLength={config.maxLength} />
          </>
        )}
      </div>
    );
  }

  function renderGroup(group: AuditionFormGroup) {
    const items = sortFormFieldsByGroup(formConfig, group).filter(
      ({ key }) => !isAuditionCheckboxField(key),
    );
    if (items.length === 0) return null;

    return (
      <section key={group} className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800">
          {AUDITION_FORM_GROUP_LABELS[group]}
        </h2>
        <div className="mt-4 space-y-4">{items.map(({ key }) => renderField(key))}</div>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <AuditionChallengeCard challenge={challenge} />

      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-slate-900">Form trình bày giải pháp của đội</h2>
        <p className="text-sm text-slate-600">
          Hoàn thiện thông tin giải pháp, minh chứng và cam kết theo đề thi chung phía trên.
        </p>
      </div>

      <form ref={formRef} className="space-y-6" onSubmit={handleFormSubmit}>
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <p className="text-sm text-slate-700">
          Trạng thái: <strong>{submissionStatusLabel(status)}</strong>
        </p>
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
          <p>
            Hạn nộp bài:{" "}
            <strong>{formatDateTimeSeconds(deadline.effectiveCloseAtIso)}</strong> (Asia/Ho_Chi_Minh)
          </p>
          {deadline.hasOverride ? (
            <p className="mt-1 text-emerald-800">
              Đã được BTC gia hạn đến: <strong>{formatDateTimeSeconds(deadline.effectiveCloseAtIso)}</strong>
            </p>
          ) : null}
          <p className="mt-1">
            Cổng nộp: <strong>{participantPhaseLabel(deadline.phase)}</strong>
          </p>
          {deadlineBlocksDraft ? (
            <p className="mt-2 text-amber-800">
              Đã hết hạn hoặc cổng đóng — không thể lưu hay nộp bài. Liên hệ BTC nếu cần gia hạn.
            </p>
          ) : null}
        </div>
        {status === "SUBMITTED" ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Bài dự thi đã được nộp thành công.
          </p>
        ) : null}
        <p className="text-sm text-slate-600">
          Các trường có dấu * là bắt buộc khi nộp bài. Liên kết phải bắt đầu bằng https:// hoặc http://.
        </p>

        {AUDITION_FORM_GROUP_ORDER.map((group) => renderGroup(group))}

        {originalityConfig.visible ? (
          <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800">
              {AUDITION_FORM_GROUP_LABELS.commitment}
            </h2>
            <div className="mt-4">
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  name="originalityDeclaration"
                  checked={originalityChecked}
                  disabled={isLocked}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setOriginalityChecked(checked);
                    if (checked) {
                      setOriginalityError(null);
                    }
                    const form = event.currentTarget.form;
                    if (!form || isLocked) return;
                    void persistDraft(form);
                  }}
                />
                {originalityConfig.label}
                {originalityConfig.required ? " *" : ""}
              </label>
              {originalityError ? <p className="mt-1 text-sm text-red-600">{originalityError}</p> : null}
            </div>
          </section>
        ) : null}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isLocked}>
            {isSubmitting ? "Đang nộp..." : "Nộp bài"}
          </Button>
          {saved && !isLocked ? <span className="text-sm text-emerald-700">{saved}</span> : null}
        </div>
        {errorMessage ? <p className="text-sm text-red-600">{errorMessage}</p> : null}
      </form>
    </div>
  );
}
