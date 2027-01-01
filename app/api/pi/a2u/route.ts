import { NextRequest, NextResponse } from "next/server";
// @ts-ignore
import PiNetwork from "pi-backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-admin-secret") !== process.env.A2U_ADMIN_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { uid } = await req.json();
  if (!uid) return NextResponse.json({ error: "uid required" }, { status: 400 });

  try {
    const pi = new PiNetwork(
      process.env.PI_TESTNET_API_KEY,
      process.env.PI_TESTNET_WALLET_PRIVATE_SEED
    );
    const paymentId = await pi.createPayment({
      amount: 0.1,
      memo: "SOSA testnet A2U test",
      metadata: { purpose: "a2u-checklist" },
      uid,
    });
    const txid = await pi.submitPayment(paymentId);
    await pi.completePayment(paymentId, txid);
    return NextResponse.json({ ok: true, paymentId, txid });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.response?.data || e?.message || String(e) },
      { status: 500 }
    );
  }
}
