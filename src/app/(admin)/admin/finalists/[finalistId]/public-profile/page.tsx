import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/guards";
import { FinalistPublicProfileForm } from "@/components/admin/finalist-public-profile-form";
import { FinalistSectionOrderEditor } from "@/components/admin/finalist-section-order-editor";
import {
  parseFinalistProfileSectionOrder,
  resolveFinalistProfileSectionOrder,
} from "@/server/domain/finalist-profile-section-order";
import { getAdminFinalistPublicProfile, loadAdminFinalistMemberRows } from "@/server/services/finalist-public-profile-service";

export default async function Page({ params }: { params: Promise<{ finalistId: string }> }) {
  await requirePermission("finalist:manage");
  const { finalistId } = await params;
  try {
    const { finalist, profile } = await getAdminFinalistPublicProfile(finalistId);
    const members = await loadAdminFinalistMemberRows(finalist.id);

    return (
      <div className="space-y-6">
        <p className="text-sm">
          <Link href="/admin/finalists" className="underline">← Đội vào chung kết</Link>
        </p>
        <div>
          <h1 className="display text-3xl">Hồ sơ công khai — {finalist.displayName}</h1>
          <p className="mt-2 text-sm text-slate-600">
            Nội dung chỉ hiển thị khi đội đã được công bố và bật công bố finalist toàn cục.
          </p>
        </div>
        <FinalistSectionOrderEditor
          finalistId={finalist.id}
          slug={profile.slug}
          published={finalist.published}
          initialOrder={resolveFinalistProfileSectionOrder(profile.sectionOrderJson)}
          usesCustomOrder={parseFinalistProfileSectionOrder(profile.sectionOrderJson) != null}
        />
        <FinalistPublicProfileForm
          finalistId={finalist.id}
          slug={profile.slug}
          published={finalist.published}
          initial={{
            projectTitle: profile.projectTitle,
            projectDescription: profile.projectDescription,
            highlightsMarkdown: profile.highlightsMarkdown,
            videoUrl: profile.videoUrl,
            demoUrl: profile.demoUrl,
            teamImageAssetId: profile.teamImageAssetId,
            members,
            showProjectTitle: profile.showProjectTitle,
            showDescription: profile.showDescription,
            showHighlights: profile.showHighlights,
            showVideo: profile.showVideo,
            showDemo: profile.showDemo,
            showMembers: profile.showMembers,
          }}
        />
      </div>
    );
  } catch {
    notFound();
  }
}
