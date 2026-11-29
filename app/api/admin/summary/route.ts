import { NextResponse } from "next/server";
import { adminError, fail, num, sbRest } from "../../_lib/sb";

export const dynamic = "force-dynamic";

const LAGOS_MS = 60 * 60 * 1000; // Africa/Lagos is UTC+1 all year (no daylight saving)
const r4 = (n: number) => Math.round(n * 10000) / 10000;

// GET -> Today / Yesterday / Total, counted from the Supabase `orders` table (Lagos days)
export async function GET(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const lagosNow = new Date(Date.now() + LAGOS_MS);
    const startToday = Date.UTC(lagosNow.getUTCFullYear(), lagosNow.getUTCMonth(), lagosNow.getUTCDate()) - LAGOS_MS;
    const startYesterday = startToday - 24 * 3600 * 1000;
    const { data } = await sbRest("orders?select=total_pi,created_at&limit=100000");
    const rows: any[] = Array.isArray(data) ? data : [];
    const box = () => ({ orders: 0, pi: 0 });
    const today = box(), yesterday = box(), total = box();
    for (const o of rows) {
      const t = new Date(o.created_at).getTime();
      const pi = num(o.total_pi);
      total.orders++; total.pi += pi;
      if (t >= startToday) { today.orders++; today.pi += pi; }
      else if (t >= startYesterday) { yesterday.orders++; yesterday.pi += pi; }
    }
    return NextResponse.json({ ok: true, today: { ...today, pi: r4(today.pi) }, yesterday: { ...yesterday, pi: r4(yesterday.pi) }, total: { ...total, pi: r4(total.pi) } });
  } catch (e: any) {
    return fail(e);
  }
}
