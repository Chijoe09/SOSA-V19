"use client";
import { useState, useEffect, useRef } from "react";

/*
  SOSA Admin Lite - /admin
  Everything here is read from / written to Supabase through the server routes (/api/admin/*).
  No demo data, no localStorage, no Clear History. The password is only kept in sessionStorage
  (gone when the tab closes) and is checked by the server on every request.
*/

const PW_KEY = "sosa_admin_pw";
const lagosTime = (iso: string) => {
  try { return new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return String(iso || ""); }
};
const pi = (n: any) => String(Number(Number(n || 0).toFixed(4)));

// shrink a phone photo before upload (phone photos are often 5 MB+; this keeps them ~300 KB)
const shrinkPhoto = (file: File, maxSide = 1200, quality = 0.82): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error("This browser cannot prepare the photo")); return; }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => { URL.revokeObjectURL(url); b ? resolve(b) : reject(new Error("Could not prepare the photo")); }, "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read this photo. Try a JPG or PNG.")); };
    img.src = url;
  });

const card: any = { background: "#111", border: "1px solid #2a2a2a", borderRadius: 12, padding: 12, marginTop: 10 };
const input: any = { width: "100%", boxSizing: "border-box", padding: 12, borderRadius: 10, border: "1px solid #333", background: "#fff", color: "#000", fontSize: 16, marginTop: 8 };
const yellowBtn: any = { background: "#f5b301", color: "#000", border: 0, borderRadius: 20, padding: "11px 16px", fontWeight: 800, fontSize: 14 };
const greyBtn: any = { background: "#2a2a2a", color: "#fff", border: 0, borderRadius: 20, padding: "9px 14px", fontWeight: 700, fontSize: 13 };
const errBox: any = { background: "#3a0d0d", color: "#ff9b9b", borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 700, marginTop: 10, wordBreak: "break-word" };

export default function AdminPage() {
  const pwRef = useRef("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [role, setRole] = useState("");
  const [pw, setPw] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [sum, setSum] = useState<any>(null);
  const [sumErr, setSumErr] = useState("");
  const [products, setProducts] = useState<any[]>([]);
  const [prodErr, setProdErr] = useState("");
  const [orders, setOrders] = useState<any[]>([]);
  const seenOrdersRef = useRef<Set<string> | null>(null);
  const [ordErr, setOrdErr] = useState("");
  const [busyId, setBusyId] = useState("");
  // product form
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [stock, setStock] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [formOk, setFormOk] = useState("");
  const [sizesText, setSizesText] = useState("")
  const [colorsText, setColorsText] = useState("")
  const [colorImages, setColorImages] = useState<Record<string, string>>({});
  const [colorStock, setColorStock] = useState<Record<string, string>>({});
  const [variantStock, setVariantStock] = useState<Record<string, string>>({});
const [uploadingColor, setUploadingColor] = useState("");

  const api = async (path: string, init: any = {}) => {
    const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
    const r = await fetch(path, {
      ...init,
      cache: "no-store",
      headers: { ...(isForm || !init.body ? {} : { "Content-Type": "application/json" }), "x-admin-password": pwRef.current },
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || "Error " + r.status);
    return j;
  };

  const loadSummary = async () => { try { setSum(await api("/api/admin/summary")); setSumErr(""); } catch (e: any) { setSumErr(e.message); } };
  const loadProducts = async () => { try { setProducts((await api("/api/admin/products")).products); setProdErr(""); } catch (e: any) { setProdErr(e.message); } };
  const loadOrders = async () => { try { setOrders((await api("/api/admin/orders")).orders); setOrdErr(""); } catch (e: any) { setOrdErr(e.message); } };
  const [refreshMsg, setRefreshMsg] = useState("");
  const loadAll = async () => { setRefreshMsg("Refreshing..."); await Promise.all([loadSummary(), loadProducts(), loadOrders()]); setRefreshMsg("✓ Updated"); setTimeout(() => setRefreshMsg(""), 2000); };
  useEffect(() => { const t = setInterval(() => { if (pwRef.current) loadOrders(); }, 10000); return () => clearInterval(t); }, []);
useEffect(() => { if (!orders.length) return; if (seenOrdersRef.current && orders.length > seenOrdersRef.current.size) { try { navigator.vibrate([300, 100, 300, 100, 300]); const ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); ctx.resume(); [0, 0.35, 0.7].forEach((t, i) => { const osc = ctx.createOscillator(); const g = ctx.createGain(); osc.connect(g); g.connect(ctx.destination); osc.frequency.value = i % 2 ? 1320 : 880; g.gain.value = 0.5; osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + 0.3); }); } catch {} } seenOrdersRef.current = new Set(orders.map((_: any, i: number) => String(i))); }, [orders]);
  const enter = async (password: string) => {
    try {
      const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { setLoginErr(j.error || "Could not log in"); return false; }
      pwRef.current = password;
      try { sessionStorage.setItem(PW_KEY, password); } catch {}
      setLoginErr(""); setRole(j.role || ""); setAuthed(true);
      return true;
    } catch { setLoginErr("Network error. Try again."); return false; }
  };

  useEffect(() => {
    (async () => {
      try { const saved = sessionStorage.getItem(PW_KEY); if (saved) await enter(saved); } catch {}
      setReady(true);
    })();
  }, []);

  // load once logged in, then refresh sales + orders every 30 seconds
  useEffect(() => {
    if (!authed) return;
    loadAll();
    const t = setInterval(() => { loadSummary(); loadOrders(); }, 30000);
    return () => clearInterval(t);
  }, [authed]);

  const logout = () => { try { sessionStorage.removeItem(PW_KEY); } catch {} pwRef.current = ""; setAuthed(false); setPw(""); setSum(null); setProducts([]); setOrders([]); };

  // ---------- products ----------
  const resetForm = () => { setEditId(null); setName(""); setPrice(""); setCategory(""); setDescription(""); setStock(""); setImageUrl(""); setSizesText(""); setColorsText(""); setColorStock({}); setVariantStock({}); setColorImages({}); setUploadingColor(""); setFormErr(""); };
  const startEdit = (p: any) => {
    setEditId(String(p.id)); setName(p.name || ""); setPrice(String(p.price ?? "")); setCategory(p.category || ""); setDescription(p.description || "");
    setStock(String(p.stock ?? "")); setImageUrl(p.image_url || ""); setFormErr(""); setFormOk("");
    setSizesText(Array.isArray(p.sizes) ? p.sizes.join(",") : (p.size ? String(p.size) : "")); setColorsText(Array.isArray(p.colors) ? p.colors.join(",") : (p.color ? String(p.color) : ""));
    setColorImages(p.color_images && typeof p.color_images === "object" ? p.color_images : {});
     setColorStock(Object.fromEntries(Object.entries(p.color_stock || {}).map(([k, v]) => [k, String(v)])));
    setVariantStock(Object.fromEntries(Object.entries(p.variant_stock || p.variantStock || {}).map(([k, v]) => [k, String(v)])));
    window.scrollTo({ top: document.getElementById("product-form")?.offsetTop || 0, behavior: "smooth" });
  };
  const onPickPhoto = async (e: any) => {
    const file: File | undefined = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setFormErr(""); setFormOk(""); setUploading(true);
    try {
      const blob = await shrinkPhoto(file);
      const fd = new FormData();
      fd.append("photo", new File([blob], "photo.jpg", { type: "image/jpeg" }));
      const j = await api("/api/admin/upload", { method: "POST", body: fd });
      setImageUrl(j.url); // auto-filled: no manual link
    } catch (er: any) { setFormErr("Photo not uploaded: " + er.message); }
    setUploading(false);
  };
  const onPickColorPhoto = async (color: string, e: any) => {
const file: File | undefined = e.target.files && e.target.files[0];
e.target.value = "";
if (!file) return;
setFormErr(""); setUploadingColor(color);
try {
const blob = await shrinkPhoto(file);
const fd = new FormData();
fd.append("photo", new File([blob], "photo.jpg", { type: "image/jpeg" }));
const j = await api("/api/admin/upload", { method: "POST", body: fd });
if (!j.url) throw new Error("no url");
setColorImages((prev) => ({ ...prev, [color]: j.url }));
} catch (err: any) { setFormErr("Color photo not uploaded: " + err.message); }
setUploadingColor("");
};
  const saveProduct = async () => {
    setFormErr(""); setFormOk("");
    if (uploading || uploadingColor) { setFormErr("Wait for the photo to finish uploading."); return; }
    if (!name.trim()) { setFormErr("Name is required."); return; }
    if (price.trim() === "" || !Number.isFinite(Number(price)) || Number(price) < 0) { setFormErr("Price must be a number (Pi)."); return; }
    if (stock.trim() === "" || !Number.isFinite(Number(stock)) || Number(stock) < 0) { setFormErr("Stock must be 0 or more."); return; }
    setSaving(true);
    try {
      const variant_stock: Record<string, number> = {};
colorsText.split(",").map((s) => s.trim()).filter(Boolean).forEach((c) =>
  sizesText.split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => {
    const v = variantStock[`${c}|${s}`] ?? variantStock[`${c}|${s.toLowerCase()}`] ?? variantStock[`${c.toLowerCase()}|${s.toLowerCase()}`];
    if (v !== undefined && v !== "") variant_stock[`${c}|${s}`] = Math.max(0, Math.floor(Number(v) || 0));
  })
);
      const body: any = { name: name.trim(), price: Number(price), category: category.trim(), description: description.trim(), stock: (Object.values(colorStock).some((v) => v !== "") ? Object.values(colorStock).reduce((a, v) => a + Math.max(0, Math.floor(Number(v) || 0)), 0) : Math.floor(Number(stock))),sizes: sizesText.split(",").map(s=>s.trim()).filter(Boolean), colors: colorsText.split(",").map(s=>s.trim()).filter(Boolean), image_url: imageUrl , color_images: Object.fromEntries(colorsText.split(",").map((s) => s.trim()).filter(Boolean).filter((c) => colorImages[c]).map((c) => [c, colorImages[c]])), color_stock: Object.fromEntries(colorsText.split(",").map((s) => s.trim()).filter(Boolean).filter((c) => colorStock[c] !== undefined && colorStock[c] !== "").map((c) => [c, Math.max(0, Math.floor(Number(colorStock[c]) || 0))])), variant_stock};
      if (editId) await api("/api/admin/products", { method: "PATCH", body: JSON.stringify({ id: editId, ...body }) });
      else await api("/api/admin/products", { method: "POST", body: JSON.stringify(body) });
      setFormOk(editId ? "Changes saved." : "Product added.");
      resetForm();
      await loadProducts();
    } catch (er: any) { setFormErr(er.message); }
    setSaving(false);
  };
  const toggleVisible = async (p: any) => {
    setBusyId("p" + p.id);
    try { await api("/api/admin/products", { method: "PATCH", body: JSON.stringify({ id: String(p.id), is_visible: !p.is_visible }) }); await loadProducts(); }
    catch (er: any) { setProdErr(er.message); }
    setBusyId("");
  };
  const deleteProduct = async (p: any) => {
    if (!window.confirm('Delete "' + p.name + '"? This cannot be undone.')) return;
    setBusyId("p" + p.id);
    try { await api("/api/admin/products?id=" + encodeURIComponent(String(p.id)), { method: "DELETE" }); if (editId === String(p.id)) resetForm(); await loadProducts(); }
    catch (er: any) { setProdErr(er.message); }
    setBusyId("");
  };

  // ---------- orders ----------
  const advance = async (o: any) => {
    // FIXED: PAID orders were returning early with next = "" and doing nothing.
    // Real flow is NEW -> PAID -> SENT -> DELIVERED
    const stUp = String(o.status || "").toUpperCase();
    const next = stUp === "NEW" || stUp === "PAID" ? "SENT" : stUp === "SENT" ? "DELIVERED" : "";
    if (!next) return;
    if (next === "DELIVERED" && !window.confirm("Mark this order DELIVERED? It will be locked and cannot be changed back.")) return;
    setBusyId("o" + o.id); setOrdErr("");
    try { await api("/api/admin/orders", { method: "PATCH", body: JSON.stringify({ id: String(o.id), status: next }) }); await loadOrders(); await loadSummary(); }
    catch (er: any) { setOrdErr(er.message); await loadOrders(); }
    setBusyId("");
  };

  const page: any = { background: "#000", color: "#fff", minHeight: "100vh", fontFamily: "Arial, sans-serif", padding: 12, maxWidth: 720, margin: "0 auto", boxSizing: "border-box" };

  if (!ready) return <div style={{ background: "#000", minHeight: "100vh" }} />;

  if (!authed) {
    return (
      <div style={{ ...page, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: "100%", maxWidth: 340, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, margin: "0 0 4px", fontWeight: 900 }}>SOSA Admin</h1>
          <p style={{ fontSize: 13, color: "#aaa", margin: "0 0 14px" }}>Enter the admin password</p>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") enter(pw); }} placeholder="Password" autoComplete="current-password" style={input} />
          {loginErr && <div style={errBox}>{loginErr}</div>}
          <button onClick={() => enter(pw)} style={{ ...yellowBtn, width: "100%", marginTop: 12, padding: "13px 0" }}>Open Admin</button>
        </div>
      </div>
    );
  }

  const box = (title: string, d: any) => (
    <div style={{ flex: 1, minWidth: 0, background: "#111", border: "1px solid #2a2a2a", borderRadius: 12, padding: "10px 8px", textAlign: "center" }}>
      <div style={{ fontSize: 11, color: "#aaa", fontWeight: 700 }}>{title}</div>
      <div style={{ fontSize: 15, fontWeight: 900, color: "#f5b301", marginTop: 4 }}>{d ? d.orders + " orders" : "..."}</div>
      <div style={{ fontSize: 13, fontWeight: 800 }}>{d ? pi(d.pi) + " Pi" : ""}</div>
    </div>
  );

  return (
    <div style={page}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h1 style={{ fontSize: 20, margin: 0, fontWeight: 900 }}>SOSA Admin</h1>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={loadAll} style={greyBtn}>{refreshMsg || "↻ Refresh"}</button>
          <button onClick={logout} style={greyBtn}>Logout</button>
        </div>
      </div>

      {/* A) DAILY SALES */}
      <h2 style={{ display: role === "admin" ? "block" : "none", fontSize: 16, margin: "16px 0 0", color: "#f5b301" }}>Sales</h2>
      <div style={{ display: role === "admin" ? "flex" : "none", gap: 8, marginTop: 8 }}>
        {box("Today", sum && sum.today)}
        {box("Yesterday", sum && sum.yesterday)}
        {box("Total", sum && sum.total)}
      </div>
      {sumErr && <div style={errBox}>Sales: {sumErr}</div>}

      {/* B) PRODUCTS */}
      <h2 id="product-form" style={{ display: role === "admin" ? "block" : "none", fontSize: 16, margin: "22px 0 0", color: "#f5b301" }}>{editId ? "Edit product" : "Add product"}</h2>
      <div style={{ ...card, display: role === "admin" ? "block" : "none" }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" style={{ ...input, marginTop: 0 }} />
        <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price (Pi) e.g. 0.05" inputMode="decimal" style={input} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} style={input}>
  <option value="">Select category</option>
 {["Bags","Flat Shoes","Heel Shoes","Wedges","Palm Slides","Trainers","Sandals","Native Wear","Shirts","Jeans","Suits","Jackets","Sportswear","Singlets","Boxers","Belts","Hats","Handmade"].map((c) => (
    <option key={c} value={c}>{c}</option>
  ))}
</select>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" rows={3} style={{ ...input, resize: "vertical" }} />
        <input value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Stock (how many)" inputMode="numeric" style={input} />
        <input value={sizesText} onChange={(e)=>setSizesText(e.target.value)} placeholder="Sizes e.g. 38,39,40 or S,M,L" style={input} />
<input value={colorsText} onChange={(e)=>setColorsText(e.target.value)} placeholder="Colours e.g. Black,Red,Gold" style={input} />
        {colorsText.split(",").map((s) => s.trim()).filter(Boolean).map((c) => (
<div key={c} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
<span style={{ fontSize: 13, minWidth: 70 }}>{c}</span>
  <input value={colorStock[c] || ""} onChange={(e) => setColorStock((prev) => ({ ...prev, [c]: e.target.value }))} placeholder="Qty" inputMode="numeric" style={{ ...input, width: 70, marginTop: 0 }} />
{colorImages[c] ? <img src={colorImages[c]} alt={c} style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8, border: "1px solid #333" }} /> : <span style={{ fontSize: 12, opacity: 0.6 }}>No photo</span>}
<label style={{ ...greyBtn, cursor: "pointer" }}>{uploadingColor === c ? "Uploading..." : colorImages[c] ? "Change" : "Add photo"}<input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => onPickColorPhoto(c, e)} /></label>
{colorImages[c] && <button onClick={() => setColorImages((prev) => { const n = { ...prev }; delete n[c]; return n; })} style={greyBtn}>Remove</button>}
</div>
))}
        <div style={{ fontSize: 13, marginTop: 10 }}>Size quantity per colour</div>
{colorsText.split(",").map((s) => s.trim()).filter(Boolean).flatMap((c) =>
  sizesText.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const key = `${c}|${s}`;
    const val = variantStock[key] ?? variantStock[`${c}|${s.toLowerCase()}`] ?? variantStock[`${c.toLowerCase()}|${s.toLowerCase()}`] ?? "";
    return (
      <div key={key} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
        <span style={{ fontSize: 13, minWidth: 120 }}>{c} - {s}</span>
        <input value={val} onChange={(e) => setVariantStock((prev) => ({ ...prev, [key]: e.target.value }))} placeholder="Qty" inputMode="numeric" style={{ ...input, width: 80, marginTop: 0 }} />
      </div>
    );
  })
)}
        <input ref={fileRef} type="file" accept="image/*" onChange={onPickPhoto} style={{ display: "none" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
          <button onClick={() => fileRef.current && fileRef.current.click()} disabled={uploading} style={{ ...yellowBtn, opacity: uploading ? 0.6 : 1 }}>{uploading ? "Uploading photo..." : "Choose Photo / Upload"}</button>
          {imageUrl ? <img src={imageUrl} alt="Product" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid #333" }} /> : <span style={{ fontSize: 12, color: "#888" }}>No photo yet</span>}
        </div>
        {imageUrl && <button onClick={() => setImageUrl("")} style={{ ...greyBtn, marginTop: 8 }}>Remove photo</button>}
        {formErr && <div style={errBox}>{formErr}</div>}
        {formOk && <div style={{ background: "#0f2a14", color: "#8fe3a0", borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 700, marginTop: 10 }}>{formOk}</div>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button onClick={saveProduct} disabled={saving || uploading || uploadingColor !== ""} style={{ ...yellowBtn, flex: 1, opacity: saving || uploading ? 0.6 : 1 }}>{saving ? "Saving..." : editId ? "Save changes" : "Add product"}</button>
          {editId && <button onClick={() => { resetForm(); setFormOk(""); }} style={greyBtn}>Cancel</button>}
        </div>
      </div>

      <h2 style={{ display: role === "admin" ? "block" : "none", fontSize: 16, margin: "22px 0 0", color: "#f5b301" }}>Products ({products.length})</h2>
      {prodErr && <div style={errBox}>Products: {prodErr}</div>}
      {products.length === 0 && !prodErr && <p style={{ fontSize: 13, color: "#888" }}>No products in Supabase yet.</p>}
      {products.map((p) => (
        <div key={p.id} style={{ ...card, display: role === "admin" ? "block" : "none", opacity: p.is_visible ? 1 : 0.6 }}>
          <div style={{ display: "flex", gap: 10 }}>
            {(p.image_url || Object.values(p.color_images || {})[0]) ? <img src={p.image_url || Object.values(p.color_images || {})[0]} alt={p.name} style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, flexShrink: 0 }} /> : <div style={{ width: 64, height: 64, borderRadius: 8, background: "#222", color: "#777", fontSize: 10, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>No photo</div>}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 800, wordBreak: "break-word" }}>{p.name}</div>
              <div style={{ fontSize: 13, color: "#f5b301", fontWeight: 700 }}>{pi(p.price)} Pi {p.category ? "• " + p.category : ""}</div>
              <div style={{ fontSize: 12, color: "#aaa" }}>Stock: {p.stock} • {p.is_visible ? "Visible in shop" : "HIDDEN from shop"}</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button onClick={() => startEdit(p)} style={greyBtn}>Edit</button>
            <button onClick={() => toggleVisible(p)} disabled={busyId === "p" + p.id} style={greyBtn}>{p.is_visible ? "Hide" : "Show"}</button>
            <button onClick={() => deleteProduct(p)} disabled={busyId === "p" + p.id} style={{ ...greyBtn, background: "#5a1414" }}>Delete</button>
          </div>
        </div>
      ))}

      {/* C) ORDERS */}
      <h2 style={{ fontSize: 16, margin: "22px 0 0", color: "#f5b301" }}>Orders ({orders.length})</h2>
      {ordErr && <div style={errBox}>Orders: {ordErr}</div>}
      {orders.length === 0 && !ordErr && <p style={{ fontSize: 13, color: "#888" }}>No orders in Supabase yet.</p>}
      {orders.map((o) => {
        const items: any[] = Array.isArray(o.items) ? o.items : [];
        const st = String(o.status || "NEW").toUpperCase();
       const isDel = !String(o.buyer_address || "").toUpperCase().startsWith("SELF PICKUP");
const overdue = !!o.sent_at && Date.now() - new Date(o.sent_at).getTime() > 3600000;
const btn: any = st === "DELIVERED" ? { background: "#00843d", color: "#fff" }
  : st === "SENT" && isDel && overdue ? { background: "#dc2626", color: "#fff" }
  : st === "SENT" && isDel ? { background: "#7c3aed", color: "#fff" }
  : st === "SENT" ? { background: "#f5b301", color: "#000" }
  : st === "PAID" ? { background: "#2563eb", color: "#fff" }
  : { background: "#fff", color: "#000" };
      const wa = String(o.buyer_phone || "").replace(/\D/g, "").replace(/^0/, "234");
        return (
          <div key={o.id} style={card}>
            <div style={{ fontSize: 12, color: "#aaa" }}>{lagosTime(o.created_at)}</div>
            <div style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>{o.buyer_name}</div>
           <div style={{ fontSize: 13 }}>Phone: <a href={"tel:" + o.buyer_phone} style={{ color: "#f5b301" }}>{o.buyer_phone}</a> <a href={"https://wa.me/" + wa + "?text=" + encodeURIComponent("Hello " + (o.buyer_name || "") + ", SOSA OUTFITS about your order")} target="_blank" style={{ background: "#25d366", color: "#000", fontWeight: 800, padding: "3px 9px", borderRadius: 8, textDecoration: "none", marginLeft: 6 }}>💬 WhatsApp</a></div>
            <div style={{ fontSize: 13, wordBreak: "break-word" }}>Address: {o.buyer_address}</div>
            <div style={{ fontSize: 13, marginTop: 6 }}>
              {items.map((it, j) => <div key={j}>• {it.name} - {it.color} / {it.size} x {it.qty} - {it.price}</div>)}
            </div>
            <div style={{ fontSize: 14, fontWeight: 800, marginTop: 6 }}>Total: {pi(o.total_pi)} Pi</div>
            <div style={{ fontSize: 11, color: "#777", marginTop: 2, wordBreak: "break-all" }}>{o.order_code} {o.buyer_username ? "• @" + o.buyer_username : ""}</div>
            <button onClick={() => advance(o)} disabled={st === "DELIVERED" || busyId === "o" + o.id} style={{ ...btn, border: 0, borderRadius: 20, padding: "12px 14px", fontWeight: 800, fontSize: 14, width: "100%", marginTop: 10, opacity: busyId === "o" + o.id ? 0.6 : 1 }}>
              {/* FIXED: PAID no longer shows as NEW */}
             {st === "DELIVERED" ? "DELIVERED ✓ (locked)" : st === "SENT" ? (isDel ? (overdue ? "🚚 SENT 1hr+ - call buyer, tap DELIVERED" : "🚚 SENT - waiting buyer") : "SENT - tap to mark DELIVERED") : st === "PAID" ? "PAID - tap to mark SENT" : "NEW - tap to mark SENT"}
            </button>
          </div>
        );
      })}
      <div style={{ height: 30 }} />
    </div>
  );
}
