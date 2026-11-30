import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { fail } from "../../_lib/sb";

export const dynamic = "force-dynamic";

// POST { password } -> checks against ADMIN_PASSWORD, returns { ok: true } if correct
export async function POST(req: Request) {
  try {
    const expected = process.env.ADMIN_PASSWORD || "";
    if (!expected) throw new Error("ADMIN_PASSWORD is not set in Vercel");
    const body: any = await req.json().catch(() => ({}));
    const got = String(body.password || "");
    const a = Buffer.from(got);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return NextResponse.json({ ok: false, error: "Wrong admin password" }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return fail(e, 400);
  }
}
