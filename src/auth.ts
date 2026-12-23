import "server-only";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authorizeCredentials, blockedDemoAccount } from "@/lib/credentials.mts";
import { isRole, type Viewer } from "@/lib/announcement-types.mts";
import { getDatabase } from "@/lib/db";

declare module "next-auth" {
  interface Session {
    user: Viewer;
  }
}

const maxAge = 8 * 60 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge },
  useSecureCookies: process.env.NODE_ENV === "production" ? true : undefined,
  logger: {
    error(error) {
      // Omit request data and internal causes from authentication logs.
      console.error("[auth]", error.name);
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: (credentials) => authorizeCredentials(getDatabase(), credentials),
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      // Auth.js can rotate the JWT on session reads. Keep the original cutoff.
      if (user) token.deadline = Date.now() + maxAge * 1000;
      if (typeof token.deadline !== "number" || Date.now() >= token.deadline) return null;
      if (!token.sub || !token.email || blockedDemoAccount(token.email)) return null;
      // Refresh display permissions and invalidate sessions for removed accounts.
      const account = getDatabase().prepare("SELECT name, role FROM users WHERE id = ? AND email = ?")
        .get(token.sub, token.email);
      if (!account || !isRole(account.role)) return null;
      token.name = String(account.name);
      token.role = account.role;
      return token;
    },
    session({ token }) {
      if (!token.sub || !token.name || !isRole(token.role) || typeof token.deadline !== "number") {
        throw new Error("Invalid session claims");
      }
      return {
        user: { id: token.sub, name: token.name, role: token.role },
        expires: new Date(token.deadline).toISOString(),
      };
    },
  },
});
