import type { Metadata } from "next";
import { FormattedText } from "@/components/public/formatted-text";
import { TheLePage } from "@/components/public/the-le/the-le-page";
import { getPublishedPage } from "@/server/services/content-service";

export const metadata: Metadata = {
  title: "Thể lệ cuộc thi",
  description:
    "Thể lệ chính thức AI Arena Viet Nam 2026: đối tượng dự thi, các vòng thi, tiêu chí chấm điểm, cơ cấu giải thưởng, lịch trình và quy định thi đấu.",
};

export default async function Page() {
  const page = await getPublishedPage("the-le");
  if (!page) {
    return <TheLePage />;
  }

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 md:px-6">
      <header className="space-y-1 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#424753]">Đại học Quốc gia Hà Nội</p>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#424753]">Trường Đại học Công nghệ</p>
        <h1 className="display pt-6 text-3xl font-extrabold text-[#1c1b1b] md:text-4xl">{page.title}</h1>
      </header>
      <div className="mt-8 rounded-2xl border border-black/[0.08] bg-white/90 p-6 shadow-sm md:p-8">
        <FormattedText text={page.bodyMarkdown} className="leading-7 text-[#424753]" />
      </div>
    </article>
  );
}
