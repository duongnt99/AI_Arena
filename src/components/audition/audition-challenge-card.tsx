import type { AuditionChallenge } from "@/config/audition-content";

function ChallengeList({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-700">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function AuditionChallengeCard({
  challenge,
  compact = false,
}: {
  challenge: AuditionChallenge;
  compact?: boolean;
}) {
  const titleParts = challenge.title.includes(":")
    ? challenge.title.split(":").map((part) => part.trim())
    : [challenge.title];

  return (
    <article
      className={`rounded-xl border border-blue-200 bg-blue-50/40 ${
        compact ? "p-4" : "p-5 md:p-6"
      }`}
    >
      <header className="space-y-1 border-b border-blue-100 pb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Đề thi Audition</p>
        <h2 className="text-lg font-bold text-slate-900 md:text-xl">{titleParts[0]}</h2>
        {titleParts[1] ? <p className="text-sm font-medium text-slate-700">{titleParts[1]}</p> : null}
      </header>

      <div className="mt-4 space-y-4">
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Bối cảnh</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{challenge.context}</p>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Thử thách</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{challenge.challenge}</p>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Yêu cầu</h3>
          <ChallengeList items={challenge.requirements} />
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Bản demo cần cho phép người dùng
          </h3>
          <ChallengeList items={challenge.demoRequirements} />
        </section>

        {challenge.optionalIdeas.length > 0 ? (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Có thể bổ sung</h3>
            <ChallengeList items={challenge.optionalIdeas} />
          </section>
        ) : null}
      </div>
    </article>
  );
}
