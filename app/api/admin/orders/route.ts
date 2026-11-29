import { NextResponse } from "next/server";
import { adminError, fail, sbRest, str } from "../../_lib/sb";

export const dynamic = "force-dynamic";

// GET -> orders, newest first
export async function GET(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const { data } = await sbRest("orders?select=*&order=created_at.desc&limit=500");
    return NextResponse.json({ ok: true, orders: Array.isArray(data) ? data : [] });
  } catch (e: any) { return fail(e); }
}

// PATCH { id, status } -> NEW -> SENT -> DELIVERED. Forward only. DELIVERED is locked.
export async function PATCH(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const body: any = await req.json().catch(() => ({}));
    const id = str(body.id, 80);
    const next = str(body.status, 20).toUpperCase();
    const expectedNow = next === "SENT" ? "NEW" : next === "DELIVERED" ? "SENT" : "";
    if (!id || !expectedNow) throw new Error("Status must be SENT or DELIVERED");
    // the update only happens if the order is STILL in the expected current status (no skipping, no going back)
    const { data } = await sbRest("orders?id=eq." + encodeURIComponent(id) + "&status=eq." + expectedNow, { method: "PATCH", body: { status: next }, prefer: "return=representation" });
    if (!Array.isArray(data) || !data.length) {
      return NextResponse.json({ ok: false, error: "This order is not " + expectedNow + " any more (already updated or locked). Refresh." }, { status: 409 });
    }
    return NextResponse.json({ ok: true, order: data[0] });
  } catch (e: any) { return fail(e, 400); }
}
