import Link from "next/link";
import { logoutAction } from "@/server/actions/auth-actions";
import { Button } from "@/components/ui/button";

export function AccessFallback({
  title,
  description,
  showHomeLink = true,
}: {
  title: string;
  description: string;
  showHomeLink?: boolean;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <div className="max-w-lg text-center">
        <h1 className="display text-4xl">{title}</h1>
        <p className="mt-2 text-slate-600">{description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <form action={logoutAction}>
            <Button type="submit">Đăng xuất</Button>
          </form>
          {showHomeLink ? (
            <Button asChild variant="outline">
              <Link href="/">Về trang chủ</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
