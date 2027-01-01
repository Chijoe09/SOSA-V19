"use client";
import { useState } from "react";

export default function A2UTest() {
  const [out, setOut] = useState("Tap button in Pi Browser Testnet");
  async function run() {
    try {
      const Pi = (window as any).Pi;
      Pi.init({ version: "2.0", sandbox: true });
      const auth = await Pi.authenticate(["username", "payments"], () => {});
      setOut(JSON.stringify(auth.user, null, 2));
    } catch (e: any) {
      setOut("Error: " + (e?.message || String(e)));
    }
  }
  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <h1>SOSA A2U Testnet</h1>
      <button onClick={run} style={{ padding: "14px 20px", fontSize: 18 }}>
        Get my UID
      </button>
      <pre style={{ whiteSpace: "pre-wrap", marginTop: 20 }}>{out}</pre>
    </main>
  );
}
