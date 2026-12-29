import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/db/prisma";
import { normalizePasswordInput, verifyPassword } from "@/lib/auth/password";
import { consumeRateLimit } from "@/lib/rate-limit";
import { normalizeEmail } from "@/lib/utils";
import { writeAuditLog } from "@/lib/audit";
import { loadSessionRoles } from "@/lib/auth/session-roles";
import { isJwtIssuedBeforePasswordChange } from "@/server/domain/session-revocation";
import { getEnv } from "@/config/env";
import { getClientIp } from "@/lib/client-ip";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: getEnv().AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: {
    signIn: "/dang-nhap",
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = normalizeEmail(String(credentials?.email ?? ""));
        const password = normalizePasswordInput(String(credentials?.password ?? ""));
        if (!email || !password) return null;
        const ip = await getClientIp();
        const ipLimit = await consumeRateLimit(`login-ip:${ip}`, 40, 15 * 60 * 1000);
        if (!ipLimit.ok) return null;
        const limit = await consumeRateLimit(`login:${email}`);
        if (!limit.ok) return null;
        const user = await prisma.user.findUnique({
          where: { emailNormalized: email },
          include: { roleAssignments: { where: { revokedAt: null } } },
        });
        if (!user || user.deletedAt || user.status === "DISABLED" || user.status === "PENDING_VERIFICATION") {
          await prisma.loginEvent.create({ data: { email, success: false } });
          return null;
        }
        if (user.status !== "ACTIVE") {
          await prisma.loginEvent.create({ data: { email, success: false } });
          return null;
        }
        if (user.lockedUntil && user.lockedUntil > new Date()) return null;
        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) {
          const failedLoginCount = user.failedLoginCount + 1;
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginCount,
              lockedUntil: failedLoginCount >= 8 ? new Date(Date.now() + 15 * 60 * 1000) : null,
            },
          });
          return null;
        }
        await prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
        });
        await prisma.loginEvent.create({
          data: { userId: user.id, email, success: true },
        });
        await writeAuditLog({
          actorUserId: user.id,
          action: "auth.login",
          entityType: "User",
          entityId: user.id,
        });
        return {
          id: user.id,
          email: user.email,
          name: user.name,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.email = user.email;
      }
      if (token.userId) {
        const snapshot = await loadSessionRoles(String(token.userId));
        const issuedAt = typeof token.iat === "number" ? token.iat : null;
        if (
          snapshot &&
          isJwtIssuedBeforePasswordChange(issuedAt, snapshot.passwordChangedAt)
        ) {
          return { ...token, userId: "", roles: [], mustChangePassword: false, exp: 0 };
        }
        token.roles = snapshot?.roles ?? [];
        token.mustChangePassword = snapshot?.mustChangePassword ?? false;
        if (snapshot?.email) token.email = snapshot.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (!token.userId) {
        session.user.id = "";
        session.user.email = "";
        session.user.roles = [];
        session.user.mustChangePassword = false;
        return session;
      }
      session.user.id = String(token.userId);
      session.user.email = String(token.email ?? "");
      session.user.roles = Array.isArray(token.roles) ? token.roles : [];
      session.user.mustChangePassword = Boolean(token.mustChangePassword);
      return session;
    },
  },
});
