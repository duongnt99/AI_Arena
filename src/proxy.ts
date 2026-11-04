import { auth } from "@/lib/auth";
import { CHANGE_PASSWORD_PATH, mustBlockForPasswordChange } from "@/lib/auth/must-change-password";
import { hasWorkspaceAccess, NO_ACCESS_PATH } from "@/server/domain/permissions";
import { NextResponse } from "next/server";

const ROLE_GATES: { prefix: string; roles: string[] }[] = [
  { prefix: "/dashboard", roles: ["PARTICIPANT", "ADMIN", "SUPER_ADMIN", "REVIEWER", "JUDGE", "TECH_OPERATOR"] },
  { prefix: "/admin", roles: ["ADMIN", "SUPER_ADMIN", "TECH_OPERATOR"] },
  { prefix: "/reviewer", roles: ["REVIEWER", "ADMIN", "SUPER_ADMIN"] },
  { prefix: "/judge", roles: ["JUDGE", "ADMIN", "SUPER_ADMIN"] },
  { prefix: "/stage", roles: ["ADMIN", "SUPER_ADMIN", "TECH_OPERATOR"] },
];

export default auth((req) => {
  const { pathname } = req.nextUrl;

  if (req.auth?.user && !req.auth.user.id) {
    const url = req.nextUrl.clone();
    url.pathname = "/dang-nhap";
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }

  if (req.auth?.user && mustBlockForPasswordChange(req.auth.user)) {
    const allowed =
      pathname === CHANGE_PASSWORD_PATH ||
      pathname.startsWith("/api/auth/");
    if (!allowed) {
      const url = req.nextUrl.clone();
      url.pathname = CHANGE_PASSWORD_PATH;
      return NextResponse.redirect(url);
    }
  }

  const gate = ROLE_GATES.find((item) => pathname === item.prefix || pathname.startsWith(`${item.prefix}/`));
  if (!gate) return NextResponse.next();
  if (!req.auth?.user) {
    const url = req.nextUrl.clone();
    url.pathname = "/dang-nhap";
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }
  const roles = req.auth.user.roles ?? [];
  if (!hasWorkspaceAccess(roles)) {
    return NextResponse.redirect(new URL(NO_ACCESS_PATH, req.url));
  }
  if (!roles.includes("SUPER_ADMIN") && !roles.some((role) => gate.roles.includes(role))) {
    return NextResponse.redirect(new URL("/403", req.url));
  }
  const response = NextResponse.next();
  response.headers.set("x-robots-tag", "noindex, nofollow");
  return response;
});

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/admin/:path*",
    "/reviewer/:path*",
    "/judge/:path*",
    "/stage/:path*",
    "/auth/:path*",
  ],
};
