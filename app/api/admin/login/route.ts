import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { fail } from "../../_lib/sb";

export const dynamic = "force-dynamic";

// POST { password } -> checks against ADMIN_PASSWORD, returns { ok: true } if correct
export async function POST(req: Request) {
  try {
    const expected = process.env.ADMIN_PASSWORD || "";
    const staffExpected = process.env.STAFF_PASSWORD || "";
    if (!expected) throw new Error("ADMIN_PASSWORD is not set in Vercel");
    const body: any = await req.json().catch(() => ({}));
    const got = String(body.password || "");
    const a = Buffer.from(got);
    const b = Buffer.from(expected);
    const c = Buffer.from(staffExpected);
const isAdmin = a.length === b.length && timingSafeEqual(a, b);
const isStaff = !!staffExpected && a.length === c.length && timingSafeEqual(a, c);
    if (!isAdmin && !isStaff) {
      return NextResponse.json({ ok: false, error: "Wrong admin password" }, { status: 401 });
    }
    return NextResponse.json({ ok: true, role: isAdmin ? "admin" : "staff" });
  } catch (e: any) {
    return fail(e, 400);
  }
}
