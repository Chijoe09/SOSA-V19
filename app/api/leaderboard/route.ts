import { NextResponse } from "next/server";
import { fail, num, sbRest, str } from "../_lib/sb";

export const dynamic = "force-dynamic";

// PUBLIC - called by the shop AFTER a Pi payment is confirmed (PAID only; never on cart / cancel / expired).
// 1) asks Pi: is this a real, completed payment for this exact order code and amount?
// 2) calls the database function place_order, which in ONE all-or-nothing step:
//      checks stock -> deducts stock -> records the stock movements -> saves the order with status NEW.
//    Not enough stock => nothing is saved and the answer is "Out of stock".
// 3) adds purchase points to Upstash Redis leaderboard EXACTLY like leaderboard/route.ts does:
//    KV_REST_API_URL / KV_REST_API_TOKEN, HGET -> HSET cumulative, LPUSH ledger
//    1 Pi = 10 pts. Only on NEW order, never on duplicate.

async function redis(cmd: (string | number)[]): Promise<any> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
      cache: "no-store",
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || j.error) return null;
    return j.result;
  } catch {
    return null;
  }
}

async function addPurchasePoints(username: string, totalPi: number, orderCode: string) {
  try {
    const user = String(username || "").replace("@", "").toLowerCase().trim().slice(0, 40);
    if (!user) return;
    const pts = Math.round(totalPi * 10 * 100) / 100;
    if (!Number.isFinite(pts) || pts <= 0) return;
    const cur = Number(await redis(["HGET", "sosa:lb:board", user])) || 0;
    const next = Math.round((cur + pts) * 100) / 100;
    // Same rule as leaderboard POST: board only ever goes up, to cumulative total
    if (next > cur + 0.000000001) {
      await redis(["HSET", "sosa:lb:board", user, String(next)]);
      await redis(["LPUSH", "sosa:lb:ledger", JSON.stringify({ user, reason: "order_points", points_added: Math.round((next - cur) * 100) / 100, order_id: orderCode, referred_user: "", date: new Date().toISOString() })]);
      await redis(["LTRIM", "sosa:lb:ledger", 0, 4999]);
    }
  } catch (e) {
    // Never fail the order because points failed
    console.error("LEADERBOARD_POINTS_FAILED:", e);
  }
}

export async function GET() {
  const map: Record<string, number> = {};
  for (const h of ["sosa:lb:board", "sosa:lb:bonus"]) {
    const flat: any[] = (await redis(["HGETALL", h])) || [];
    for (let i = 0; i < flat.length; i += 2)
      map[flat[i]] = (map[flat[i]] || 0) + (Number(flat[i + 1]) || 0);
  }
  return NextResponse.json(Object.entries(map).map(([name, pts]) => ({ name, pts })));
}
export async function POST(req: Request) {
  try {
    const b: any = await req.json().catch(() => ({}));
    const order_code = str(b.order_code, 60).toUpperCase();
    const payment_id = str(b.payment_id, 120);
    const total_pi = num(b.total_pi, NaN);
    const buyer_name = str(b.buyer_name, 120);
    const buyer_phone = str(b.buyer_phone, 40);
    const buyer_address = str(b.buyer_address, 400);
    const buyer_username = str(b.buyer_username, 60);
    if (!/^SOSA-[A-Z0-9-]{4,40}$/.test(order_code)) throw new Error("Invalid order code");
    if (!payment_id) throw new Error("payment_id required");
    if (!Number.isFinite(total_pi) || total_pi <= 0) throw new Error("Invalid total");
    if (!buyer_name || !buyer_phone || !buyer_address || !buyer_username) throw new Error("Buyer name, phone, address and username are required");
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 60).map((i: any) => ({
      product_id: str(i && i.product_id, 80),
      name: str(i && i.name, 120),
      size: str(i && i.size, 10),
      color: str(i && i.color, 30),
      color_image: str(i && i.color_image, 500),
      qty: Math.max(1, Math.floor(num(i && i.qty, 1))),
      price: str(i && i.price, 20),
    }));
    if (!items.length) throw new Error("Order has no items");
    if (items.some((i: any) => !i.product_id)) throw new Error("Every item needs a product_id");

    // verify the payment with Pi
    const host = req.headers.get("host") || ""; const apiKey = host.includes("testnet") ? process.env.PI_API_KEY_TESTNET : process.env.PI_API_KEY;
    if (!apiKey) throw new Error("PI_API_KEY is not set in Vercel");
    let pr: Response;
    try {
      pr = await fetch("https://api.minepi.com/v2/payments/" + encodeURIComponent(payment_id), { headers: { Authorization: "Key " + apiKey }, cache: "no-store" });
    } catch { return NextResponse.json({ ok: false, error: "Could not reach Pi to verify the payment. Try again." }, { status: 502 }); }
    if (!pr.ok) return NextResponse.json({ ok: false, error: "Payment could not be verified with Pi" }, { status: pr.status >= 500 ? 502 : 403 });
    const pd: any = await pr.json().catch(() => ({}));
    const done = pd && pd.status && pd.status.developer_completed === true;
    const sameCode = String((pd && pd.metadata && pd.metadata.orderCode) || "").trim().toUpperCase() === order_code;
    const sameAmount = Math.abs(num(pd && pd.amount, -1) - total_pi) < 0.00001;
    if (!done || !sameCode || !sameAmount) return NextResponse.json({ ok: false, error: "Payment does not match this order" }, { status: 403 });

    const order = { buyer_name, buyer_phone, buyer_address, total_pi, buyer_username, order_code, payment_id, tx_id: str(b.tx_id, 120), delivery_type: str(b.delivery_type, 20) };
    try {
      const { data } = await sbRest("rpc/place_order", { method: "POST", body: { p_order: order, p_items: items } });
      const isDuplicate = !!(data && data.duplicate);
      // ONLY add points for a NEW order, never for a duplicate retry
      if (!isDuplicate) {
        await addPurchasePoints(buyer_username, total_pi, order_code);
      }
      return NextResponse.json({ ok: true, duplicate: isDuplicate, status: "NEW" });
    } catch (e: any) {
      const m = String((e && e.message) || "");
      if (m.startsWith("OUT_OF_STOCK:")) {
        const [, name, have, want] = m.split(":");
        console.error("PAID BUT OUT OF STOCK - refund needed. payment:", payment_id, "order:", order_code, "item:", name, "have", have, "want", want);
        return NextResponse.json({ ok: false, error: "Out of stock", detail: name + " (only " + have + " left, you ordered " + want + ")", paid: true, payment_id }, { status: 409 });
      }
      if (m.startsWith("PRODUCT_GONE:")) {
        console.error("PAID BUT PRODUCT GONE - refund needed. payment:", payment_id, "order:", order_code);
        return NextResponse.json({ ok: false, error: "Out of stock", detail: "an item is no longer sold", paid: true, payment_id }, { status: 409 });
      }
      if (e && (e.code === "PGRST202" || /place_order/.test(m) && /function/i.test(m))) {
        return NextResponse.json({ ok: false, error: "Stock setup missing: run supabase-stock-setup.sql in Supabase" }, { status: 500 });
      }
      throw e;
    }
  } catch (e: any) { return fail(e, 400); }
}
