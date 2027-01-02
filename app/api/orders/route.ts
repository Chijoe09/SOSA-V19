import { NextResponse } from "next/server";
import { fail, num, sbRest, str } from "../_lib/sb";

export const dynamic = "force-dynamic";

// PUBLIC - called by the shop AFTER a Pi payment is confirmed (PAID only; never on cart / cancel / expired).
// 1) asks Pi: is this a real, completed payment for this exact order code and amount?
// 2) calls the database function place_order, which in ONE all-or-nothing step:
//      checks stock -> deducts stock -> records the stock movements -> saves the order with status NEW.
//    Not enough stock => nothing is saved and the answer is "Out of stock".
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
return NextResponse.json({ ok: true, duplicate: !!(data && data.duplicate), status: "NEW" });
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


// GET - called by My Orders to sync status (NEW / SENT / DELIVERED) from Supabase.
// ?username=@chijoe09
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const username = str(u.searchParams.get("username") || "", 60);
    if (!username) return NextResponse.json({ ok: false, error: "username required" }, { status: 400 });
    const { data } = await sbRest(
      "orders?buyer_username=eq." + encodeURIComponent(username) + "&select=*&order=created_at.desc",
      { method: "GET" }
    );
    const orders = (Array.isArray(data) ? data : []).map((o: any) => ({
      order_code: o.order_code,
      status: o.status,
      total_pi: o.total_pi,
      created_at: o.created_at,
      buyer_username: o.buyer_username,
            items: o.items,
      buyer_name: o.buyer_name,
      buyer_phone: o.buyer_phone,
      buyer_address: o.buyer_address,
      delivery_type: o.delivery_type,
      tx_id: o.tx_id,
    }));
    return NextResponse.json({ ok: true, orders, data: orders });
  } catch (e: any) {
    return fail(e, 400);
  }
}
// PATCH - buyer confirms delivery. Only SENT delivery orders, only own username+code.
export async function PATCH(req: Request) {
  try {
    const b: any = await req.json().catch(() => ({}));
    const code = str(b.order_code, 40).toUpperCase();
    const username = str(b.username, 60);
    if (!code || !username) return NextResponse.json({ ok: false, error: "code and username required" }, { status: 400 });
    const { data } = await sbRest(`orders?order_code=eq.${encodeURIComponent(code)}&buyer_username=eq.${encodeURIComponent(username)}&select=*`, { method: "GET" });
    const o = Array.isArray(data) ? data[0] : null;
    if (!o) return NextResponse.json({ ok: false, error: "Order not found" }, { status: 404 });
    if (o.status !== "SENT") return NextResponse.json({ ok: false, error: "Order is not SENT yet" }, { status: 400 });
    if (o.delivery_type !== "delivery") return NextResponse.json({ ok: false, error: "Pickup orders are confirmed in shop" }, { status: 400 });
    await sbRest(`orders?order_code=eq.${encodeURIComponent(code)}`, { method: "PATCH", body: { status: "DELIVERED" } });
    return NextResponse.json({ ok: true });
  } catch (e: any) { return fail(e, 400); }
}
