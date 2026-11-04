"use client";

import Link from "next/link";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type AdminNavSection = {
  title: string;
  links: ReadonlyArray<readonly [string, string]>;
};

export function AdminShell({
  navSections,
  logoutAction,
  children,
}: {
  navSections: ReadonlyArray<AdminNavSection>;
  logoutAction: (formData: FormData) => void | Promise<void>;
  children: React.ReactNode;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navContent = (
    <>
      <p className="font-semibold">Quản trị AI Arena Viet Nam</p>
      <nav className="mt-4 space-y-5 text-sm">
        {navSections.map((section) => (
          <section key={section.title}>
            <p className="px-2 text-[0.68rem] font-bold uppercase tracking-wider text-white/45">
              {section.title}
            </p>
            <div className="mt-1 space-y-1">
              {section.links.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="block rounded px-2 py-1 text-white/80 hover:bg-white/10"
                  onClick={() => setMobileNavOpen(false)}
                >
                  {label}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </nav>
      <form action={logoutAction} className="mt-6">
        <Button type="submit" variant="accent" size="sm">
          Đăng xuất
        </Button>
      </form>
    </>
  );

  return (
    <div className="min-h-dvh bg-slate-100 lg:flex">
      <aside
        className="hidden w-60 shrink-0 overflow-y-auto bg-[#0B1F3A] p-4 text-white lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:h-dvh"
      >
        {navContent}
      </aside>

      <div className="flex w-full min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-slate-100 px-4 py-3 lg:hidden">
          <Dialog.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800"
                aria-label="Mở menu quản trị"
              >
                <Menu className="h-5 w-5" />
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/50" />
              <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(100%,18rem)] flex-col overflow-y-auto bg-[#0B1F3A] p-4 text-white shadow-xl outline-none">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <Dialog.Title className="text-sm font-semibold">Menu quản trị</Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10"
                      aria-label="Đóng menu"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </Dialog.Close>
                </div>
                {navContent}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <p className="truncate text-sm font-semibold text-slate-800">Quản trị AI Arena</p>
        </header>

        <main className="w-full max-w-full min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
