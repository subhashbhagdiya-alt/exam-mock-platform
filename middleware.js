import { NextResponse } from "next/server";

const COOKIE = "exam_pre_access";

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

async function rpc(name, payload) {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store"
  });
  if (!response.ok) return null;
  return response.json();
}

export async function middleware(request) {
  if (process.env.ONE_TIME_ACCESS_ENABLED !== "true") return NextResponse.next();

  const incomingToken = request.nextUrl.searchParams.get("access");
  if (incomingToken) {
    const cleanUrl = request.nextUrl.clone();
    cleanUrl.searchParams.delete("access");
    if (!/^[A-Za-z0-9_-]{40,100}$/.test(incomingToken)) {
      cleanUrl.searchParams.set("access_error", "invalid");
      return NextResponse.redirect(cleanUrl);
    }
    const sessionToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
    const consumed = await rpc("consume_one_time_access_link", {
      p_token_hash: await sha256(incomingToken),
      p_session_hash: await sha256(sessionToken)
    });
    if (!consumed) {
      cleanUrl.searchParams.set("access_error", "used_or_expired");
      return NextResponse.redirect(cleanUrl);
    }
    const response = NextResponse.redirect(cleanUrl);
    response.cookies.set(COOKIE, sessionToken, {
      httpOnly: true, secure: request.nextUrl.protocol === "https:",
      sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30
    });
    return response;
  }

  const sessionToken = request.cookies.get(COOKIE)?.value;
  if (sessionToken && /^[a-f0-9]{64}$/.test(sessionToken)) {
    const valid = await rpc("validate_one_time_access_session", { p_session_hash: await sha256(sessionToken) });
    if (valid === true) return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  url.searchParams.set("access_error", "required");
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.json|icons/|api/access/create).*)"]
};
