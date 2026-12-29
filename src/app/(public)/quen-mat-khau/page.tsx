import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/forms/forgot-password-form";
import { createCaptchaChallenge } from "@/lib/captcha";

export const metadata: Metadata = { title: "Quên mật khẩu" };

export default function Page() {
  const captcha = createCaptchaChallenge();
  return (
    <div className="px-4 py-16">
      <ForgotPasswordForm captcha={captcha} />
    </div>
  );
}
