import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";

const hasGoogle = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

// The dev "demo login" is available whenever Google is not configured or we are
// not running in production. It lets the app run locally with zero OAuth setup.
export const demoLoginEnabled =
  !hasGoogle || process.env.NODE_ENV !== "production";

// Comma-separated allowlist of emails permitted to sign in via Google. Empty =>
// no restriction (any Google account is accepted, the historical behavior).
const allowedEmails = new Set(
  (process.env.AUTH_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

const providers: NextAuthConfig["providers"] = [];

if (hasGoogle) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  );
}

if (demoLoginEnabled) {
  providers.push(
    Credentials({
      id: "demo",
      name: "Demo",
      credentials: {},
      authorize: async () => ({
        id: "demo-user",
        name: "Demo User",
        email: "demo@roadpack.app",
      }),
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  callbacks: {
    signIn: async ({ user, account }) => {
      // The allowlist only gates Google; the demo login stays unrestricted.
      if (account?.provider !== "google") return true;
      // Empty list => no restriction (historical behavior).
      if (allowedEmails.size === 0) return true;
      return Boolean(user.email && allowedEmails.has(user.email.toLowerCase()));
    },
    authorized: async ({ auth }) => Boolean(auth),
  },
});
