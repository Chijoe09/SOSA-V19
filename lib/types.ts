export type Product = {
  id: string;
  name: string;
  price_pi: number;
  pricePi?: number;
  price?: number;
  stock?: number;
  description?: string;
  image_url?: string;
  image?: string;
  created_at?: string;
  category?: string;
  cat?: string;
  sizes?: string[];
  colors?: string[];
  colours?: string[];
  size?: string;
  color?: string;
  colour?: string;
  selectedSize?: string;
  selectedColor?: string;
};

export type Order = {
  id?: string;
  buyer_name?: string;
  product_name?: string;
  amount_pi?: number;
  status?: string;
  created_at?: string;
};

export type OrderRow = {
  id?: string;
  created_at?: string;
  phone?: string;
  customer?: string;
  buyer_name?: string;
  productName?: string;
  product_name?: string;
  amount_pi?: number;
  amount?: number;
  deliveryType?: string;
  delivery_type?: string;
  payment?: string;
  txid?: string;
  status?: string;
  [key: string]: any;
};

export type DeliveryType = "delivery" | "pickup" | string;

export type CartLine = {
  product: Product;
  qty: number;
  quantity?: number;
  deliveryType?: DeliveryType;
  size?: string;
  color?: string;
};

export type CartItem = CartLine;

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
