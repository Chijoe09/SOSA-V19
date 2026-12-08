import { supabase } from "./supabase";
import type { Product } from "./types";

export const DELIVERY_FEE = 0.5;
export const FREE_DELIVERY_THRESHOLD = 20;

// Accept 1 or 2 args - DevCheckout calls it with (cart, isDelivery)
export function cartTotal(items: any[], _second?: any): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, i) => {
    const price = i?.product?.price_pi ?? i?.price_pi ?? i?.price ?? 0;
    const qty = i?.qty ?? i?.quantity ?? 1;
    return sum + price * qty;
  }, 0);
}

export function cartCount(items: any[]): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, i) => sum + (i?.qty ?? i?.quantity ?? 0), 0);
}

export async function loadProducts(): Promise<Product[]> {
  const { data } = await supabase.from("products").select("*").order("created_at", { ascending: false });
  return (data || []) as Product[];
}

export const SHOE_SIZES = ["35","36","37","38","39","40","41","42","43","44","45","46"];
export const CLOTH_SIZES = ["S","M","L","XL","XXL"];

export function sizesFor(p: any): string[] {
  if (Array.isArray(p?.sizes) && p.sizes.length) return p.sizes.map((s: any) => String(s).trim()).filter(Boolean);
  if (p?.size) return [String(p.size)];
  const cat = String(p?.category || p?.cat || "").toLowerCase();
  const name = String(p?.name || "").toLowerCase();
  if (cat.includes("bag") || name.includes("bag")) return ["One Size"];
  if (cat.includes("heel") || cat.includes("flat") || cat.includes("palm") || cat.includes("slide") || cat.includes("shoe") || cat.includes("sandal") || cat.includes("sneaker")) return SHOE_SIZES;
  if (cat.includes("tshirt") || cat.includes("t-shirt") || cat.includes("shirt") || cat.includes("jean") || cat.includes("trouser") || cat.includes("native") || cat.includes("set") || cat.includes("top")) return CLOTH_SIZES;
  return SHOE_SIZES;
}
export function colorsFor(p: any): string[] {
  if (Array.isArray(p?.colors) && p.colors.length) return p.colors.map((s: any) => String(s).trim()).filter(Boolean);
  if (Array.isArray(p?.colours) && p.colours.length) return p.colours.map((s: any) => String(s).trim()).filter(Boolean);
  if (p?.color) return [String(p.color)];
  if (p?.colour) return [String(p.colour)];
  return ["Black","Red","Gold","Silver","Blue","Brown","White"];
}
