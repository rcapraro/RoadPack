import { auth } from "@/lib/auth";

// Protect every route except the sign-in page, the auth API and static assets.
export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = Boolean(req.auth);
  const isOnSignin = nextUrl.pathname.startsWith("/signin");

  if (isOnSignin) {
    if (isLoggedIn) {
      return Response.redirect(new URL("/roadmap", nextUrl));
    }
    return;
  }

  if (!isLoggedIn) {
    const signInUrl = new URL("/signin", nextUrl);
    signInUrl.searchParams.set("callbackUrl", nextUrl.pathname + nextUrl.search);
    return Response.redirect(signInUrl);
  }
});

export const config = {
  // Skip Next internals, the auth handler and static files.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
