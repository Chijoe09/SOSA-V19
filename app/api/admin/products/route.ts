import { NextResponse } from "next/server";
import { adminError, staffError, fail, num, sbRest, str } from "../../_lib/sb";

export const dynamic = "force-dynamic";

function clean(b: any, partial: boolean) {
  const out: any = {};
  if (!partial || b.name !== undefined) {
    out.name = str(b.name, 120);
    if (!out.name) throw new Error("Name is required");
  }
  if (!partial || b.price !== undefined) {
    out.price = num(b.price, NaN);
    if (!Number.isFinite(out.price) || out.price < 0) throw new Error("Price must be a number (Pi)");
  }
  if (!partial || b.category !== undefined) out.category = str(b.category, 60);
  if (!partial || b.description !== undefined) out.description = str(b.description, 1000);
  if (!partial || b.stock !== undefined) {
    out.stock = Math.floor(num(b.stock, NaN));
    if (!Number.isFinite(out.stock) || out.stock < 0) throw new Error("Stock must be 0 or more");
  }
    if (!partial || b.sizes !== undefined) {
    out.sizes = Array.isArray(b.sizes) ? b.sizes.map((s: any) => String(s).trim()).filter(Boolean) : (b.sizes ? [String(b.sizes).trim()] : []);
  }
  if (!partial || b.colors !== undefined) {
    out.colors = Array.isArray(b.colors) ? b.colors.map((s: any) => String(s).trim()).filter(Boolean) : (b.colors ? [String(b.colors).trim()] : []);
  }
  if (!partial || b.image_url !== undefined) {
    out.image_url = str(b.image_url, 500);
    if (out.image_url && !/^https:\/\//.test(out.image_url)) throw new Error("Photo link must be an https link (use the Upload button)");
  }
   if (!partial || b.images !== undefined) {
    const arr = Array.isArray(b.images) ? b.images : [];
    const imgs = arr
      .map((x: any) => ({ url: str(x && x.url, 500), color: str(x && x.color, 40) }))
      .filter((x: any) => x.url)
      .slice(0, 6);
    for (const x of imgs) if (!/^https:\/\//.test(x.url)) throw new Error("Each photo link must be an https link");
    out.images = imgs;
    // keep the old single photo in sync = first photo (cover)
    if (imgs.length) out.image_url = imgs[0].url;
    else if (b.images !== undefined && b.image_url === undefined) out.image_url = "";
  }
  if (b.is_visible !== undefined) out.is_visible = !!b.is_visible;
  if (!partial || b.color_images !== undefined) out.color_images = (b.color_images && typeof b.color_images === "object" && !Array.isArray(b.color_images)) ? Object.fromEntries(Object.entries(b.color_images).filter(([k, v]: any) => k && typeof v === "string" && v.startsWith("https://"))) : {};
    if (b.color_stock !== undefined) out.color_stock = (b.color_stock && typeof b.color_stock === "object" && !Array.isArray(b.color_stock)) ? Object.fromEntries(Object.entries(b.color_stock).filter(([k, v]: any) => k).map(([k, v]: any) => [k, Math.max(0, Math.floor(Number(v) || 0))])) : {};
  if (b.variant_stock !== undefined) out.variant_stock = (b.variant_stock && typeof b.variant_stock === "object" && !Array.isArray(b.variant_stock)) ? Object.fromEntries(Object.entries(b.variant_stock).filter(([k, v]: any) => k).map(([k, v]: any) => [k, Math.max(0, Math.floor(Number(v) || 0))])) : {};
  return out;
}

// GET -> ALL products (including hidden), newest first
export async function GET(req: Request) {
  const bad = staffError(req);
  if (bad) return bad;
  try {
    const { data } = await sbRest("products?select=*&order=created_at.desc&limit=2000");
    return NextResponse.json({ ok: true, products: Array.isArray(data) ? data : [] });
  } catch (e: any) { return fail(e); }
}

// POST -> add a product
export async function POST(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const body: any = await req.json().catch(() => ({}));
    const row = clean(body, false);
    if (row.is_visible === undefined) row.is_visible = true;
    const { data } = await sbRest("products", { method: "POST", body: row, prefer: "return=representation" });
    return NextResponse.json({ ok: true, product: Array.isArray(data) ? data[0] : data });
  } catch (e: any) { return fail(e, 400); }
}

// PATCH { id, ...fields } -> edit / hide / show
export async function PATCH(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const body: any = await req.json().catch(() => ({}));
    const id = str(body.id, 80);
    if (!id) throw new Error("id required");
    const row = clean(body, true);
    if (!Object.keys(row).length) throw new Error("nothing to update");
    const { data } = await sbRest("products?id=eq." + encodeURIComponent(id), { method: "PATCH", body: row, prefer: "return=representation" });
    if (!Array.isArray(data) || !data.length) return NextResponse.json({ ok: false, error: "Product not found" }, { status: 404 });
    return NextResponse.json({ ok: true, product: data[0] });
  } catch (e: any) { return fail(e, 400); }
}

// DELETE ?id=... -> delete
export async function DELETE(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const id = str(new URL(req.url).searchParams.get("id"), 80);
    if (!id) throw new Error("id required");
    const { data } = await sbRest("products?id=eq." + encodeURIComponent(id), { method: "DELETE", prefer: "return=representation" });
    if (!Array.isArray(data) || !data.length) return NextResponse.json({ ok: false, error: "Product not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e: any) { return fail(e, 400); }
}
