import { NextResponse } from "next/server";
import { BUCKET, adminError, fail, sbEnv } from "../../_lib/sb";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// POST multipart form-data { photo } -> uploads to Supabase Storage bucket "product-photos", returns the public image_url
export async function POST(req: Request) {
  const bad = adminError(req);
  if (bad) return bad;
  try {
    const { url, key } = sbEnv();
    const form = await req.formData();
    const file: any = form.get("photo");
    if (!file || typeof file.arrayBuffer !== "function") throw new Error("No photo received");
    const ext = TYPES[String(file.type)];
    if (!ext) throw new Error("Photo must be JPG, PNG or WEBP");
    if (file.size > 4 * 1024 * 1024) throw new Error("Photo is too big (max 4 MB)");
    const path = "p-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
    const r = await fetch(url + "/storage/v1/object/" + BUCKET + "/" + path, {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": String(file.type), "x-upsert": "true" },
      body: Buffer.from(await file.arrayBuffer()),
    });
    if (!r.ok) {
      const t: any = await r.json().catch(() => ({}));
      throw new Error("Upload failed: " + (t.message || t.error || r.status) + " (does the public bucket '" + BUCKET + "' exist? run supabase-setup.sql)");
    }
    return NextResponse.json({ ok: true, url: url + "/storage/v1/object/public/" + BUCKET + "/" + path });
  } catch (e: any) { return fail(e, 400); }
}
