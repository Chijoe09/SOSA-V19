import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// PUBLIC (no password): the shop reads this.
// Returns every VISIBLE product from the Supabase `products` table.
// Uses the same Vercel env vars your Admin already uses:
//   SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY
// The key stays on the server; the browser only receives the product fields below.
export async function GET() {
  try {
    const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
    if (!url || !key) throw new Error("Supabase is not connected: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel");

    const r = await fetch(
      url + "/rest/v1/products?select=*&is_visible=eq.true&order=created_at.asc&limit=2000",
      { headers: { apikey: key, Authorization: "Bearer " + key }, cache: "no-store" }
    );
    const data: any = await r.json().catch(() => null);
    if (!r.ok) throw new Error((data && (data.message || data.error)) || "Supabase error " + r.status);

    const products = (Array.isArray(data) ? data : []).map((p: any) => ({
      id: p.id,
      created_at: p.created_at,
      name: p.name,
      price: p.price,
      category: p.category,
      description: p.description,
      stock: p.stock,
      color_stock: p.color_stock ?? {},
      variantStock: p.variant_stock,
      image_url: p.image_url,
      images: Array.isArray(p.images) ? p.images : [],
      is_visible: p.is_visible,
      visible: p.is_visible,
      sizes: p.sizes ?? p.size ?? null,
size: p.size ?? p.sizes ?? null,
colours: p.colours ?? p.colors ?? null,
colors: p.colors ?? p.colours ?? null,
color: p.color ?? p.colour ?? null,
      color_images: p.color_images ?? {},
colour: p.colour ?? p.color ?? null,
    }));
    return NextResponse.json({ ok: true, products }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String((e && e.message) || e) }, { status: 500 });
  }
}
