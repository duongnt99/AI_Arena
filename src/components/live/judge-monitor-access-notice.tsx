import Link from "next/link";

export function JudgeMonitorAccessNotice({
  title,
  message,
  backHref,
  backLabel,
}: {
  title: string;
  message: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <p className="text-sm">
        <Link href={backHref} className="underline">{backLabel}</Link>
        {" · "}
        <Link href="/judge" className="underline">Giám khảo</Link>
      </p>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-[#0b1f3a]">
        <h1 className="display text-2xl font-semibold">{title}</h1>
        <p className="mt-3 text-base leading-relaxed">{message}</p>
      </div>
    </div>
  );
}
