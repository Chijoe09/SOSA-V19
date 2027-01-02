"use client";
import { useState } from "react";

export default function A2UTest() {
  const [secret, setSecret] = useState("");
  const [out, setOut] = useState("");

  async function loadPi(): Promise<any> {
    if ((window as any).Pi) return (window as any).Pi;
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://sdk.minepi.com/pi-sdk.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Pi SDK failed"));
      document.body.appendChild(s);
    });
    const Pi = (window as any).Pi;
    Pi.init({ version: "2.0", sandbox: window.location.hostname.includes("testnet") });
    return Pi;
  }

  async function run() {
    setOut("Authenticating...");
    try {
      const Pi = await loadPi();
      const auth = await Pi.authenticate(["username", "payments"], () => {});
      const uid = auth?.user?.uid;
      if (!uid) { setOut("No UID from Pi"); return; }
      setOut("UID: " + uid + "\nSending A2U...");
      const r = await fetch("/api/a2u-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, uid }),
      });
      setOut("UID: " + uid + "\n" + (await r.text()));
    } catch (e: any) {
      setOut("Error: " + (e?.message || e));
    }
  }

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <h1>A2U Test</h1>
      <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Secret" style={{ width: "100%", padding: 12 }} />
      <button onClick={run} style={{ marginTop: 12, padding: 12 }}>Send 0.01 Test Pi</button>
      <pre style={{ whiteSpace: "pre-wrap", marginTop: 16 }}>{out}</pre>
    </main>
  );
}
