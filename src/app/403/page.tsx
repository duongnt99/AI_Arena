import { AccessFallback } from "@/components/auth/access-fallback";

export default function ForbiddenPage() {
  return (
    <AccessFallback
      title="Không có quyền truy cập"
      description="Tài khoản của bạn không được phép mở trang này."
    />
  );
}
