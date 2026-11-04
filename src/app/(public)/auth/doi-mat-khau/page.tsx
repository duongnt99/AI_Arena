import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/guards";
import { mustBlockForPasswordChange } from "@/lib/auth/must-change-password";
import { logoutAction } from "@/server/actions/auth-actions";
import { ChangePasswordForm } from "@/components/forms/change-password-form";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page() {
  const user = await requireUser({ allowPendingPasswordChange: true });
  const forced = mustBlockForPasswordChange(user);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="display text-3xl">Đổi mật khẩu</h1>
      {forced ? (
        <p className="mt-3 text-sm text-amber-800">
          Tài khoản Reviewer/Giám khảo cần đặt mật khẩu cá nhân trước khi sử dụng hệ thống. Sau khi đổi mật khẩu,
          bạn sẽ đăng nhập lại.
        </p>
      ) : (
        <p className="mt-3 text-sm text-slate-600">Cập nhật mật khẩu đăng nhập của bạn.</p>
      )}
      <ChangePasswordForm />
      <form action={logoutAction} className="mt-6">
        <Button type="submit" variant="outline">Đăng xuất</Button>
      </form>
    </div>
  );
}
