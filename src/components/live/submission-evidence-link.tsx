export function SubmissionEvidenceLink({ url }: { url: string }) {
  const trimmed = url.trim();
  if (!trimmed) return null;
  return (
    <p className="mt-4 text-sm text-slate-700">
      Link nộp minh chứng của đội thi:{" "}
      <a
        href={trimmed}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-blue-700 underline"
      >
        Mở link nộp minh chứng
      </a>
    </p>
  );
}
