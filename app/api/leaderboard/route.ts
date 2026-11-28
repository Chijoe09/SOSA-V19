import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/*
  SOSA points - REAL Upstash Redis ONLY (the Vercel KV store connected to this project).
  There is NO in-memory fallback. If KV_REST_API_URL / KV_REST_API_TOKEN are missing, every request throws
  and returns an error, so points can never silently live somewhere that resets.

  Keys (same names already in your Redis):
    sosa:lb:board            hash  user -> ORDER points (highest ever reported; never goes down)
    sosa:lb:bonus            hash  user -> referral / bonus points (only ever added to)
    sosa:lb:seen:ref-<buyer> key   claimed once per REFERRED user => the 5-pt referral reward is paid once
    sosa:lb:ledger           list  points history / audit log
  total(user) = board + bonus   (the header AND the Leadership Board both read this same total)

  Referral rule: referrer gets 5 pts, ONCE per referred user, when that user completes their FIRST PAID order.
*/

const REFERRAL_POINTS = 5;

// "chijoe09i" is a typo of "chijoe09": always merged into chijoe09
const ALIASES: Record<string, string> = { chijoe09i: "chijoe09" };

// ONE-TIME BACKFILL: @davinsky already bought through @chijoe09's link and @chijoe09 got 0 -> +5, once.
const BACKFILL = { referrer: "chijoe09", buyer: "davinsky" };

const normUser = (v: any) => {
  let k = String(v ?? "").replace("@", "").toLowerCase().trim();
  if (ALIASES[k]) k = ALIASES[k];
  return k.slice(0, 40);
};
const num = (v: any, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;

// ---------- Upstash Redis REST (the only storage) ----------
async function redis(cmd: (string | number)[]): Promise<any> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    throw new Error("KV_REST_API_URL / KV_REST_API_TOKEN missing - Upstash Redis is not connected to this deployment");
  }
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("Redis error: " + (j.error || r.status));
  return j.result;
}

type Hash = "board" | "bonus";
async function readAll(h: Hash): Promise<Map<string, number>> {
  const flat: any[] = (await redis(["HGETALL", "sosa:lb:" + h])) || [];
  const m = new Map<string, number>();
  for (let i = 0; i + 1 < flat.length; i += 2) m.set(String(flat[i]), Number(flat[i + 1]) || 0);
  return m;
}
const getVal = async (h: Hash, user: string): Promise<number> => Number(await redis(["HGET", "sosa:lb:" + h, user])) || 0;
const setVal = (h: Hash, user: string, v: number) => redis(["HSET", "sosa:lb:" + h, user, String(v)]);
const addVal = (h: Hash, user: string, d: number) => redis(["HINCRBYFLOAT", "sosa:lb:" + h, user, String(d)]);
// true only the FIRST time this key is claimed (once-only gate)
const claim = async (key: string): Promise<boolean> => (await redis(["SET", "sosa:lb:" + key, "1", "NX"])) === "OK";
const exists = async (key: string): Promise<boolean> => Number(await redis(["EXISTS", "sosa:lb:" + key])) === 1;

async function pushLedger(e: { user: string; reason: string; points_added: number; order_id: string; referred_user: string }) {
  await redis(["LPUSH", "sosa:lb:ledger", JSON.stringify({ ...e, points_added: round(e.points_added), date: new Date().toISOString() })]);
  await redis(["LTRIM", "sosa:lb:ledger", 0, 4999]);
}
async function readLedger(user: string): Promise<any[]> {
  const all: string[] = (await redis(["LRANGE", "sosa:lb:ledger", 0, 4999])) || [];
  return all.map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter((e: any) => e && e.user === user);
}
// every bonus point goes through here, so every point has an audit-log row
async function award(user: string, reason: string, points: number, orderId: string, referredUser: string) {
  await addVal("bonus", user, points);
  await pushLedger({ user, reason, points_added: points, order_id: orderId, referred_user: referredUser });
}

// +5 for @chijoe09 because @davinsky already bought. Own once-only key, so it can never pay twice.
async function ensureBackfill() {
  if (await claim("seen:ref-backfill-" + BACKFILL.buyer + "-" + BACKFILL.referrer)) {
    await award(BACKFILL.referrer, "referral_reward_backfill", REFERRAL_POINTS, "backfill-" + BACKFILL.buyer + "-first-order", BACKFILL.buyer);
    // also close the live gate for this buyer so his later orders can't pay the referrer again
    await claim("seen:ref-" + BACKFILL.buyer);
  }
}

async function buildBoard() {
  const [board, bonus] = await Promise.all([readAll("board"), readAll("bonus")]);
  const users = new Set<string>([...Array.from(board.keys()), ...Array.from(bonus.keys())]);
  const rows: { name: string; pts: number }[] = [];
  users.forEach((u) => {
    const k = normUser(u);
    if (!k) return;
    const pts = (board.get(u) || 0) + (bonus.get(u) || 0);
    const ex = rows.find((r) => r.name === "@" + k);
    if (ex) ex.pts = round(ex.pts + pts); // an old alias row still in Redis is merged, never shown twice
    else rows.push({ name: "@" + k, pts: round(pts) });
  });
  rows.sort((a, b) => b.pts - a.pts);
  return rows;
}

// GET               -> the whole board (same numbers the header uses)
// GET ?history=user -> points history / audit log for one user
// GET ?debug=user   -> raw Redis values for one user (read-only check)
export async function GET(req: Request) {
  try {
    await ensureBackfill();
    const sp = new URL(req.url).searchParams;
    const history = sp.get("history");
    if (history) return NextResponse.json({ ok: true, user: normUser(history), history: await readLedger(normUser(history)), storage: "upstash-redis" });
    const dbg = sp.get("debug");
    if (dbg) {
      const u = normUser(dbg);
      const [b, bo] = await Promise.all([getVal("board", u), getVal("bonus", u)]);
      return NextResponse.json({
        ok: true, user: u, storage: "upstash-redis",
        "sosa:lb:board": b, "sosa:lb:bonus": bo, total: round(b + bo),
        backfill_done: await exists("seen:ref-backfill-" + BACKFILL.buyer + "-" + BACKFILL.referrer),
      });
    }
    return NextResponse.json({ ok: true, board: await buildBoard(), storage: "upstash-redis" });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Server error", board: [] }, { status: 500 });
  }
}

// POST { buyer, buyerPts, referrer, orderId, orderTotal }
export async function POST(req: Request) {
  try {
    const body: any = await req.json().catch(() => ({}));
    const buyer = normUser(body.buyer);
    if (!buyer) return NextResponse.json({ ok: false, error: "buyer required" }, { status: 400 });
    const referrer = normUser(body.referrer);
    const buyerPts = num(body.buyerPts, 1e7);
    const orderTotal = num(body.orderTotal, 1e4);
    const orderId = String(body.orderId ?? "").trim().slice(0, 80);
    const isSync = orderId.startsWith("sync-");

    await ensureBackfill();

    // 1) ORDER points: merge, never down. Every increase goes to the audit log.
    if (buyerPts > 0) {
      const cur = await getVal("board", buyer);
      if (buyerPts > cur + 1e-9) {
        await setVal("board", buyer, buyerPts);
        await pushLedger({ user: buyer, reason: isSync ? "order_points_sync" : "order_points", points_added: buyerPts - cur, order_id: orderId, referred_user: "" });
      }
    }

    // 2) REFERRAL: referrer +5 pts, ONCE per referred user, on that user's FIRST PAID order only.
    let referralPaid = 0;
    let referralNote = "";
    if (referrer && referrer !== buyer && orderId && !isSync && orderTotal > 0) {
      const pointsBeforeThisOrder = buyerPts - orderTotal * 10; // buyerPts is cumulative and already includes this order
      if (pointsBeforeThisOrder > 0.05) {
        referralNote = "not_first_paid_order";
      } else if (await claim("seen:ref-" + buyer)) {
        await award(referrer, "referral_reward", REFERRAL_POINTS, orderId, buyer);
        referralPaid = REFERRAL_POINTS;
      } else {
        referralNote = "already_paid_for_this_user";
      }
    }
    return NextResponse.json({ ok: true, referralPaid, referralNote, board: await buildBoard(), storage: "upstash-redis" });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Server error" }, { status: 500 });
  }
}
