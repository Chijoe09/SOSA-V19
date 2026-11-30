import { NextResponse } from "next/server";
import { adminError, fail, sbRest } from "../../_lib/sb";

export const dynamic = "force-dynamic";

// ADMIN (password): stock movements = sales history, newest first
// each row: product, qty sold, order code, stock before / after, date
export async function GET(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const { data } = await sbRest("stock_movements?select=*&order=created_at.desc&limit=300");
    return NextResponse.json({ ok: true, movements: Array.isArray(data) ? data : [] });
  } catch (e: any) { return fail(e); }
}
