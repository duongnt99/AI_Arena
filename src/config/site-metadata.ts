import type { Metadata } from "next";
import { LANDING_ASSETS } from "@/config/landing-assets";

export const SITE_TITLE = "AI Arena Viet Nam 2026";

const siteDescription =
  "Cuộc thi AI Arena Viet Nam do ĐHQGHN, Trường Đại học Công nghệ và Google phối hợp tổ chức.";

export function createSiteMetadata(): Metadata {
  const metadataBase = new URL(process.env.APP_URL || "http://localhost:3000");

  return {
    metadataBase,
    title: {
      default: SITE_TITLE,
      template: `%s | ${SITE_TITLE}`,
    },
    description: siteDescription,
    applicationName: SITE_TITLE,
    openGraph: {
      title: SITE_TITLE,
      description:
        "Sân chơi quốc gia về prompting với Gemini và Google AI Studio. Chung kết 8 đội, proof of concept 5–10 phút.",
      locale: "vi_VN",
      type: "website",
      siteName: SITE_TITLE,
    },
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [{ url: LANDING_ASSETS.badgeTech }],
    },
    robots: { index: true, follow: true },
  };
}
