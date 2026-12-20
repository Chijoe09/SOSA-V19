import { NextResponse } from "next/server";
import { fail, num, sbRest, str } from "../../_lib/sb";

export const dynamic = "force-dynamic";

// PUBLIC - called by the shop BEFORE the Pi wallet opens. Read-only: it changes nothing.
// POST { items: [{ product_id, qty }] } -> { ok: true }  or  409 { error: "Out of stock", detail }
// So a customer is never asked to pay for something that is already sold out.
export async function POST(req: Request) {
  try {
    const b: any = await req.json().catch(() => ({}));
    const want = new Map<string, number>();
    for (const i of (Array.isArray(b.items) ? b.items : []).slice(0, 60)) {
            const id = str(i && i.product_id, 80);
          const color = str(i && i.color, 80);
      if (!id) throw new Error("Every item needs a product_id");
      want.set(id + "|" + color, (want.get(id + "|" + color) || 0) + Math.max(1, Math.floor(num(i && i.qty, 1))));
    }
    if (!want.size) throw new Error("No items");
    const list = Array.from(new Set(Array.from(want.keys()).map((k) => k.split("|")[0]))).join(",")
    const { data } = await sbRest("products?select=id,name,stock,color_stock,is_visible&id=in.(" + encodeURIComponent(list) + ")");
    const have = new Map<string, any>();
    for (const p of Array.isArray(data) ? data : []) have.set(String(p.id), p);
    const short: string[] = [];
           want.forEach((qty, key) => {
      const id = key.split("|")[0]; const color = key.split("|")[1] || "";
      const p = have.get(id);
      const left = (color && p && p.color_stock && p.color_stock[color] !== undefined) ? num(p.color_stock[color]) : num(p && p.stock);
      if (!p || p.is_visible === false) short.push("an item in your cart is no longer sold");
      else if (left < qty) short.push(p.name + (color ? " " + color : "") + " (only " + left + " left, you ordered " + qty + ")");
    });
    if (short.length) return NextResponse.json({ ok: false, error: "Out of stock", detail: short.join("; ") }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (e: any) { return fail(e, 400); }
}
