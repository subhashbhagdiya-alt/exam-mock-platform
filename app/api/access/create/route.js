import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";

export const runtime = "nodejs";

function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
function unauthorized() { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

export async function POST(request) {
  const expected = process.env.ONE_TIME_LINK_ADMIN_SECRET || "";
  const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!expected || !supplied) return unauthorized();
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return unauthorized();

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return NextResponse.json({ error: "Server database credentials are not configured." }, { status: 503 });

  const token = randomBytes(32).toString("base64url");
  const hours = 24;
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error } = await client.from("one_time_access_links").insert({
    token_hash: sha256(token),
    expires_at: expiresAt
  });
  if (error) return NextResponse.json({ error: "Could not create access link." }, { status: 500 });

  const base = (process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, "");
  return NextResponse.json({
    success: true,
    link: `${base}/?access=${token}`,
    expires_at: expiresAt,
    use_limit: 1,
    session_days_after_first_open: 30
  }, { headers: { "Cache-Control": "no-store" } });
}
