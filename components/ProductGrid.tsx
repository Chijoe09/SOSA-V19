"use client";
import { useEffect, useState } from "react";
import { loadProducts, sizesFor, colorsFor } from "@/lib/products";
import type { Product } from "@/lib/types";
import ProductImage from "./ProductImage";

export default function ProductGrid({ onAdd }: { onAdd: (p: Product) => void }) {
  const [items, setItems] = useState<Product[]>([]);
  const [sel, setSel] = useState<Record<string, { size: string; color: string }>>({});
  useEffect(() => { loadProducts().then(setItems); }, []);
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 md:grid-cols-3 xl:grid-cols-4">
      {items.map((p) => {
        const sizes = sizesFor(p);
        const colors = colorsFor(p);
        const cur = sel[p.id] || { size: sizes[0], color: colors[0] };
        const img = (p as any).image || (p as any).image_url;
        const price = (p as any).pricePi ?? (p as any).price_pi ?? (p as any).price ?? 0;
        return (
          <article key={p.id} className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <div className="aspect-[4/5] bg-neutral-200 dark:bg-neutral-900"><ProductImage src={img} alt={p.name} /></div>
            <div className="space-y-2 p-4">
              <h3 className="font-semibold">{p.name}</h3>
              <p>{Number(price).toFixed(4)} Pi</p>
              <label className="block text-xs">Size
                <select value={cur.size} onChange={(e) => setSel((s) => ({ ...s, [p.id]: { ...cur, size: e.target.value } }))} className="mt-1 w-full rounded-lg border p-2">
                  {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="block text-xs">Colour
                <select value={cur.color} onChange={(e) => setSel((s) => ({ ...s, [p.id]: { ...cur, color: e.target.value } }))} className="mt-1 w-full rounded-lg border p-2">
                  {colors.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <button disabled={(p.stock ?? 1) <= 0} onClick={() => onAdd({ ...p, size: cur.size, color: cur.color, selectedSize: cur.size, selectedColor: cur.color })}
                className="w-full rounded-xl bg-black py-2 text-white disabled:opacity-40 dark:bg-white dark:text-black">
                {(p.stock ?? 1) > 0 ? "Add to cart" : "Out of stock"}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
