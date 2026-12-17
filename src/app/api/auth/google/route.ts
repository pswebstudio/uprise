import crypto from "node:crypto";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Starts Google sign-in (OAuth2 authorization-code flow). Requires GOOGLE_CLIENT_ID/SECRET. */
export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return Response.redirect(new URL("/login?error=google_not_configured", request.url));
  }
  const state = crypto.randomBytes(24).toString("base64url");
  const secure = process.env.NODE_ENV === "production" && !request.url.startsWith("http://localhost") && !request.url.startsWith("http://127.0.0.1");
  (await cookies()).set("hp_oauth_state", state, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 600 });
  const redirectUri = new URL("/api/auth/google/callback", request.url).toString();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return Response.redirect(url);
}
