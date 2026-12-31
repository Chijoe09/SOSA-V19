import { NextResponse } from "next/server";
import { staffError, roleOf, fail, sbRest, str } from "../../_lib/sb";

export const dynamic = "force-dynamic";

// GET -> orders, newest first
export async function GET(req: Request) {
  const bad = staffError(req);
  if (bad) return bad;
  try {
    const { data } = await sbRest("orders?select=*&order=created_at.desc&limit=500");
    return NextResponse.json({ ok: true, role: roleOf(req), orders: Array.isArray(data) ? data : [] });
  } catch (e: any) { return fail(e); }
}

// PATCH { id, status } -> NEW -> SENT -> DELIVERED. Forward only. DELIVERED is locked.
export async function PATCH(req: Request) {
  const bad = staffError(req);
  if (bad) return bad;
  try {
    const body: any = await req.json().catch(() => ({}));
    const id = str(body.id, 80);
    const next = str(body.status, 20).toUpperCase();
  const statusFilter = next === "SENT" ? "in.(NEW,PAID)" : next === "DELIVERED" ? "eq.SENT" : "";
if (!id || !statusFilter) throw new Error("Status must be SENT or DELIVERED");
// The update only happens if the order is still in the expected current status (no skipping, no going back)
const { data } = await sbRest("orders?id=eq." + encodeURIComponent(id) + "&status=" + statusFilter, { method: "PATCH", body: { status: next, ...(next === "SENT" ? { sent_at: new Date().toISOString() } : {}) }, prefer: "return=representation" });
if (!Array.isArray(data) || !data.length) {
  if (!data || !Array.isArray(data) || data.length !== 1) return NextResponse.json({ ok: false, error: "This order is not " + (next === "SENT" ? "NEW/PAID" : "SENT") + " any more (already updated or locked). Refresh." }, { status: 409 });
}
return NextResponse.json({ ok: true, order: data[0] });
  } catch (e: any) { return fail(e, 400); }
}
