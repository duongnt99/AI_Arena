import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FinalistTeamProfile } from "@/components/public/finalists/finalist-team-profile";
import { getProductionCompetition } from "@/server/services/competition-service";
import { loadPublishedFinalistProfileBySlug } from "@/server/services/finalist-public-profile-service";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const competition = await getProductionCompetition();
  if (!competition) return { title: "Finalist" };
  const profile = await loadPublishedFinalistProfileBySlug({
    slug,
    competitionId: competition.id,
    finalistPublicationEnabled: Boolean(competition.settings.finalistPublicationEnabled),
  });
  if (!profile) return { title: "Finalist" };
  const title = `${profile.displayName} | Top 8 Finalists`;
  const description =
    profile.projectTitle ||
    `Đội ${profile.displayName} — Vòng Chung kết AI Arena Viet Nam 2026.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: profile.teamImageUrl ? [{ url: profile.teamImageUrl }] : undefined,
    },
  };
}

export default async function FinalistProfilePage({ params }: Props) {
  const { slug } = await params;
  const competition = await getProductionCompetition();
  if (!competition) notFound();
  const profile = await loadPublishedFinalistProfileBySlug({
    slug,
    competitionId: competition.id,
    finalistPublicationEnabled: Boolean(competition.settings.finalistPublicationEnabled),
  });
  if (!profile) notFound();
  return <FinalistTeamProfile profile={profile} />;
}
