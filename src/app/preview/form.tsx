"use client";
import { useActionState, useState } from "react";
import type { Preview } from "@/lib/preview";
import type { Network } from "@/lib/networks";
import { previewAction, type PreviewState } from "./actions";
import { EXAMPLES } from "./examples";

const VERDICT = { danger: "Don't sign unless you're certain", caution: "Check before you sign", "no-red-flags": "No known red flags" } as const;

function Result({ p }: { p: Preview }) {
  return (
    <section aria-live="polite">
      <div className="card">
        <span className={`badge ${p.verdict}`}>{VERDICT[p.verdict]}</span>
        <div className="headline">{p.headline}</div>
        {p.verdict === "no-red-flags" && <div className="meta">That isn&apos;t a guarantee. Only sign if this is what you meant to do.</div>}
      </div>
      {p.risks.map((r, i) => <div key={i} className={r.level === "danger" ? "err risk" : "warn"}>{r.text}</div>)}
      <div className="card"><h2>Details</h2>
        <dl>
          {p.fee && <><dt>Network fee</dt><dd>about {p.fee.formatted} {p.fee.symbol}{p.fee.excludesL1Fee && <span className="small"> (plus a small L1 data fee)</span>}</dd></>}
          {p.details.map((d, i) => <div key={i} style={{ display: "contents" }}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}
        </dl>
        {p.notes.map((n, i) => <p key={i} className="small" style={{ marginBottom: 0 }}>{n}</p>)}
      </div>
    </section>
  );
}

export function PreviewForm({ networks }: { networks: Pick<Network, "id" | "name">[] }) {
  const [state, action, pending] = useActionState<PreviewState, FormData>(previewAction, { result: null, error: null });
  const [request, setRequest] = useState("");
  const [from, setFrom] = useState("");
  const [network, setNetwork] = useState("auto");
  return (
    <>
      <form className="card search" action={action}>
        <label htmlFor="request" className="small">Wallet request, transaction or typed data (JSON)</label>
        <textarea id="request" name="request" rows={8} required spellCheck={false} value={request} onChange={(e) => setRequest(e.target.value)} placeholder='{ "method": "eth_sendTransaction", "params": [ … ] }' />
        <div className="row">
          <input className="grow" name="from" aria-label="Your wallet address" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Your wallet, if the request doesn't include it" spellCheck={false} />
          <select name="network" aria-label="Network" value={network} onChange={(e) => setNetwork(e.target.value)}>
            <option value="auto">Network from request</option>
            {networks.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
          <button className="btn" type="submit" disabled={pending}>{pending ? "Checking…" : "Check"}</button>
        </div>
        <div className="row small">Try: {EXAMPLES.map((x) => <button key={x.name} type="button" className="link" onClick={() => { setRequest(JSON.stringify(x.request, null, 2)); setFrom(""); setNetwork("auto"); }}>{x.name}</button>)}</div>
      </form>
      {!pending && state.error && <div className="err" role="alert">{state.error}</div>}
      {!pending && state.result && <Result p={state.result} />}
    </>
  );
}
