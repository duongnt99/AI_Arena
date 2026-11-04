import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { FinalistProductVideo } from "@/components/public/finalists/finalist-product-video";
import { FormattedText } from "@/components/public/formatted-text";
import type { FinalistProfileSectionId } from "@/server/domain/finalist-profile-section-order";
import type { PublicFinalistProfileDetail } from "@/server/services/finalist-public-profile-service";

function MembersSection({ profile }: { profile: PublicFinalistProfileDetail }) {
  if (profile.members.length === 0) return null;
  return (
    <div>
      <h2 className="display text-lg font-bold text-[#062f73]">Thành viên đội thi</h2>
      <ul className="mt-8 flex flex-wrap justify-center gap-5 md:gap-6">
        {profile.members.map((member) => (
          <li
            key={member.teamMemberId}
            className="w-full max-w-[220px] rounded-3xl border border-white/80 bg-white/95 p-5 text-center shadow-[0_12px_40px_-20px_rgba(6,47,115,0.35)]"
          >
            <div className="mx-auto h-28 w-28 overflow-hidden rounded-2xl bg-gradient-to-br from-[#e8f0fe] via-white to-[#fef7e0] shadow-inner">
              {member.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={member.photoUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span
                  className="flex h-full w-full items-center justify-center text-3xl font-bold text-[#062f73]/25"
                  aria-hidden
                >
                  {member.displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <p className="mt-4 font-semibold text-[#062f73]">{member.displayName}</p>
            <p className="mt-1 text-sm text-slate-600">{member.roleLabel}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectSection({ profile }: { profile: PublicFinalistProfileDetail }) {
  if (!profile.projectTitle && !profile.projectDescription) return null;
  return (
    <div className="space-y-10">
      {profile.projectTitle ? (
        <div>
          <h2 className="display text-sm font-bold uppercase tracking-widest text-[#1a73e8]">Dự án</h2>
          <p className="display mt-2 text-2xl font-bold text-[#062f73] md:text-3xl">{profile.projectTitle}</p>
        </div>
      ) : null}
      {profile.projectDescription ? (
        <div>
          <h2 className="display text-lg font-bold text-[#062f73]">Giới thiệu</h2>
          <FormattedText text={profile.projectDescription} className="mt-3 text-base leading-8 text-slate-700" />
        </div>
      ) : null}
    </div>
  );
}

function HighlightsSection({ profile }: { profile: PublicFinalistProfileDetail }) {
  if (!profile.highlightsMarkdown) return null;
  return (
    <div>
      <h2 className="display text-lg font-bold text-[#062f73]">Điểm nổi bật</h2>
      <FormattedText text={profile.highlightsMarkdown} className="mt-3 text-base leading-8 text-slate-700" />
    </div>
  );
}

function VideoSection({ profile }: { profile: PublicFinalistProfileDetail }) {
  if (!profile.productVideo) return null;
  return (
    <FinalistProductVideo watchUrl={profile.productVideo.watchUrl} embed={profile.productVideo.embed} />
  );
}

function DemoSection({ profile }: { profile: PublicFinalistProfileDetail }) {
  if (!profile.demoUrl) return null;
  return (
    <div>
      <a
        href={profile.demoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4285F4] px-8 py-3.5 text-lg font-extrabold text-white shadow-[0_4px_14px_rgba(66,133,244,0.35)] transition hover:bg-[#2f72df]"
      >
        Trải nghiệm Demo
        <ExternalLink className="h-5 w-5" aria-hidden />
      </a>
    </div>
  );
}

const SECTION_RENDERERS: Record<
  FinalistProfileSectionId,
  (props: { profile: PublicFinalistProfileDetail }) => ReactNode
> = {
  members: MembersSection,
  project: ProjectSection,
  highlights: HighlightsSection,
  video: VideoSection,
  demo: DemoSection,
};

export function FinalistProfileOrderedSections({ profile }: { profile: PublicFinalistProfileDetail }) {
  return (
    <>
      {profile.sectionOrder.map((sectionId) => {
        const Section = SECTION_RENDERERS[sectionId];
        const node = Section({ profile });
        if (!node) return null;
        return <div key={sectionId}>{node}</div>;
      })}
    </>
  );
}
