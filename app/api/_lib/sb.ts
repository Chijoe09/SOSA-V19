import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

/*
  Supabase access for SOSA - SERVER ONLY (the browser never sees a Supabase key).
  Env vars (Vercel -> Settings -> Environment Variables):
    SUPABASE_URL                 (or NEXT_PUBLIC_SUPABASE_URL)  e.g. https://xxxx.supabase.co
    SUPABASE_SERVICE_ROLE_KEY    the service_role key (server only - never put it in the app code)
    ADMIN_PASSWORD               the password for /admin
    PI_API_KEY                   already set for Pi payments
  Uses Supabase's REST API directly, so no extra npm package is needed.
*/

export const BUCKET = "product-photos";

export function sbEnv() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) throw new Error("Supabase is not connected: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel");
  return { url, key };
}

// Calls Supabase PostgREST. Throws with Supabase's own error message when something fails.
export async function sbRest(path: string, init: { method?: string; body?: any; prefer?: string } = {}): Promise<{ status: number; data: any }> {
  const { url, key } = sbEnv();
  const headers: Record<string, string> = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  if (init.prefer) headers.Prefer = init.prefer;
  const r = await fetch(url + "/rest/v1/" + path, {
    method: init.method || "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await r.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) {
    const msg = (data && (data.message || data.error || data.hint)) || "Supabase error " + r.status;
    const err: any = new Error(String(msg));
    err.status = r.status;
    err.code = data && data.code;
    throw err;
  }
  return { status: r.status, data };
}

export function fail(e: any, fallbackStatus = 500) {
  return NextResponse.json({ ok: false, error: String((e && e.message) || e || "Server error") }, { status: fallbackStatus });
}

// Admin check: header x-admin-password must equal ADMIN_PASSWORD (constant-time compare)
export function adminError(req: Request): NextResponse | null {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected) return NextResponse.json({ ok: false, error: "ADMIN_PASSWORD is not set in Vercel" }, { status: 500 });
  const got = req.headers.get("x-admin-password") || "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ ok: false, error: "Wrong admin password" }, { status: 401 });
  return null;
}
export function roleOf(req: Request): "admin" | "staff" | null {
  const got = Buffer.from(req.headers.get("x-admin-password") || "");
  const eq = (s: string) => { const b = Buffer.from(s || ""); return !!s && got.length === b.length && timingSafeEqual(got, b); };
  if (eq(process.env.ADMIN_PASSWORD || "")) return "admin";
  if (eq(process.env.STAFF_PASSWORD || "")) return "staff";
  return null;
}
export function staffError(req: Request): NextResponse | null {
  return roleOf(req) ? null : NextResponse.json({ ok: false, error: "Wrong password" }, { status: 401 });
}

export const num = (v: any, def = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};
export const str = (v: any, max: number) => String(v ?? "").trim().slice(0, max);
