"use client";
import { useState } from "react";

export default function A2UTest() {
  const [secret, setSecret] = useState("");
  const [out, setOut] = useState("");
  async function send() {
    setOut("Sending...");
    const r = await fetch("/api/a2u-test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret }),
    });
    setOut(JSON.stringify(await r.json(), null, 2));
  }
  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <h1>SOSA A2U Testnet</h1>
      <input type="password" value={secret} onChange={e => setSecret(e.target.value)}
        placeholder="Admin secret" style={{ padding: 12, width: "100%" }} />
      <button onClick={send} style={{ padding: "14px 20px", fontSize: 18, marginTop: 16 }}>
        Send 0.01 Test Pi
      </button>
      <pre style={{ whiteSpace: "pre-wrap", marginTop: 20 }}>{out}</pre>
    </main>
  );
}
