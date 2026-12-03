import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";

async function redis(cmd: (string|number)[]) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  const r = await fetch(url!, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(cmd), cache: "no-store" });
  const j: any = await r.json().catch(() => ({}));
  return j.result;
}

export async function GET() {
  // Set board to 25.5 = 22.7 old + 2.8 missing from 0.28 Pi order
  await redis(["HSET", "sosa:lb:board", "chijoe09", "25.5"]);
  await redis(["LPUSH", "sosa:lb:ledger", JSON.stringify({ user: "chijoe09", reason: "order_points_fix", points_added: 2.8, order_id: "fix-missing-028-order", referred_user: "", date: new Date().toISOString() })]);
  const board = await redis(["HGET", "sosa:lb:board", "chijoe09"]);
  const bonus = await redis(["HGET", "sosa:lb:bonus", "chijoe09"]);
  return NextResponse.json({ ok: true, board: Number(board)||0, bonus: Number(bonus)||0, total: (Number(board)||0)+(Number(bonus)||0) });
    }
