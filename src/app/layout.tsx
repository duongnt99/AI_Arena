import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toaster";
import { createSiteMetadata } from "@/config/site-metadata";
import "@/lib/app-fonts";
import "./globals.css";

export const metadata = createSiteMetadata();

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="vi"
      data-scroll-behavior="smooth"
      className="h-full antialiased"
    >
      <body className="min-h-full bg-[var(--background)] font-sans text-[var(--foreground)]">
        {children}
        <ToastProvider />
      </body>
    </html>
  );
}
