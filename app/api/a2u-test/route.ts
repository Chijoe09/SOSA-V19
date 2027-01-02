import { NextResponse } from "next/server";
// @ts-ignore
import PiNetwork from "pi-backend";

export async function POST(req: Request) {
  try {
    const { secret } = await req.json();
    if (!secret || secret !== process.env.A2U_ADMIN_SECRET)
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });

    const pi = new PiNetwork(
      process.env.PI_TESTNET_API_KEY,
      process.env.PI_TESTNET_PRIVATE_SEED
    );
    const paymentId = await pi.createPayment({
      amount: 0.01,
      memo: "SOSA A2U test",
      metadata: { test: true },
      uid: "18f6fd02-f0f7-4ad5-9461-de433125ad1b",
    });
    await pi.approvePayment(paymentId);
    const txid = await pi.submitPayment(paymentId);
    await pi.completePayment(paymentId, txid);
    return NextResponse.json({ paymentId, txid });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.response?.data || e?.message || String(e) },
      { status: 500 }
    );
  }
}
