import { Card } from "@/components/ui/form";
import type { SubmissionContentField, SubmissionContentFlag, SubmissionContentLink } from "@/lib/submission-content";

type AssetView = {
  label: string;
  filename: string;
  url: string;
};

function FieldBlock({ label, value, multiline }: SubmissionContentField) {
  if (!value.trim()) {
    return (
      <div>
        <p className="text-sm font-medium text-slate-700">{label}</p>
        <p className="mt-1 text-sm text-slate-500">—</p>
      </div>
    );
  }
  if (multiline) {
    return (
      <div>
        <p className="text-sm font-medium text-slate-700">{label}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">{value}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <p className="mt-1 text-sm text-slate-900">{value}</p>
    </div>
  );
}

export function SubmissionContentPanel({
  fields,
  links,
  flags,
  assets,
}: {
  fields: SubmissionContentField[];
  links: SubmissionContentLink[];
  flags: SubmissionContentFlag[];
  assets: AssetView[];
}) {
  return (
    <div className="space-y-4">
      <Card>
        <h3 className="font-semibold">Nội dung bài Audition</h3>
        <div className="mt-4 space-y-5">
          {fields.map((field) => (
            <FieldBlock key={field.label} {...field} />
          ))}
        </div>
      </Card>

      {links.length > 0 ? (
        <Card>
          <h3 className="font-semibold">Liên kết</h3>
          <ul className="mt-4 space-y-2 text-sm">
            {links.map((link) => (
              <li key={link.label}>
                <span className="font-medium text-slate-700">{link.label}: </span>
                <a href={link.href} target="_blank" rel="noreferrer" className="break-all text-blue-700 underline">
                  {link.href}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {assets.length > 0 ? (
        <Card>
          <h3 className="font-semibold">Tệp đính kèm</h3>
          <ul className="mt-4 space-y-2 text-sm">
            {assets.map((asset) => (
              <li key={asset.label}>
                <span className="font-medium text-slate-700">{asset.label}: </span>
                <a href={asset.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                  {asset.filename}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <h3 className="font-semibold">Cam kết</h3>
        <ul className="mt-4 space-y-2 text-sm">
          {flags.map((flag) => (
            <li key={flag.label}>
              <span className="font-medium text-slate-700">{flag.label}: </span>
              {flag.value ? "Có" : "Không"}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
