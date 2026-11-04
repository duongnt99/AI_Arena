import type { AuditionFormConfig, AuditionFormFieldKey, AuditionFormGroup } from "@/config/audition-content";
import {
  AUDITION_FORM_GROUP_LABELS,
  AUDITION_FORM_GROUP_ORDER,
  isAuditionCheckboxField,
  isAuditionTextInputField,
  isAuditionUrlField,
  sortFormFieldsByGroup,
} from "@/config/audition-content";
import { SUBMISSION_URL_FORMAT_HINT } from "@/server/domain/submission-rules";
import { Input, Textarea } from "@/components/ui/form";

export function AuditionFieldDescription({ helperText }: { helperText: string }) {
  const trimmed = helperText.trim();
  if (!trimmed) return null;
  return <p className="mt-1 text-sm leading-6 text-slate-600">{trimmed}</p>;
}

export function AuditionFieldLabel({
  label,
  required,
}: {
  label: string;
  required: boolean;
}) {
  return (
    <p className="text-sm font-medium text-slate-900">
      {label}
      {required ? " *" : ""}
    </p>
  );
}

function PreviewField({ fieldKey, config }: { fieldKey: AuditionFormFieldKey; config: AuditionFormConfig[AuditionFormFieldKey] }) {
  if (!config.visible || isAuditionCheckboxField(fieldKey)) return null;

  const placeholder =
    config.placeholder || (isAuditionUrlField(fieldKey) ? SUBMISSION_URL_FORMAT_HINT : undefined);

  return (
    <div>
      <AuditionFieldLabel label={config.label} required={config.required} />
      <AuditionFieldDescription helperText={config.helperText} />
      {isAuditionUrlField(fieldKey) || isAuditionTextInputField(fieldKey) ? (
        <Input
          disabled
          readOnly
          type={isAuditionUrlField(fieldKey) ? "url" : "text"}
          placeholder={placeholder}
          className="mt-2"
        />
      ) : (
        <Textarea disabled readOnly placeholder={placeholder} className="mt-2 min-h-24" />
      )}
      {!isAuditionUrlField(fieldKey) && !isAuditionTextInputField(fieldKey) && config.maxLength > 1 ? (
        <p className="mt-1 text-right text-xs text-slate-500">0 / {config.maxLength}</p>
      ) : null}
    </div>
  );
}

export function AuditionFormPreview({ formConfig }: { formConfig: AuditionFormConfig }) {
  const originality = formConfig.originalityDeclaration;

  function renderGroup(group: AuditionFormGroup) {
    const items = sortFormFieldsByGroup(formConfig, group).filter(
      ({ key }) => !isAuditionCheckboxField(key),
    );
    if (items.length === 0) return null;

    return (
      <section key={group} className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-800">
          {AUDITION_FORM_GROUP_LABELS[group]}
        </h3>
        <div className="mt-4 space-y-4">
          {items.map(({ key, config }) => (
            <PreviewField key={key} fieldKey={key} config={config} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <p className="text-sm text-slate-600">
        Xem trước form nộp bài (chỉ đọc). Các trường có dấu * là bắt buộc khi nộp bài.
      </p>
      {AUDITION_FORM_GROUP_ORDER.map((group) => renderGroup(group))}
      {originality.visible ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-800">
            {AUDITION_FORM_GROUP_LABELS.commitment}
          </h3>
          <label className="mt-4 flex gap-2 text-sm text-slate-900">
            <input type="checkbox" disabled />
            {originality.label}
            {originality.required ? " *" : ""}
          </label>
        </section>
      ) : null}
    </div>
  );
}
