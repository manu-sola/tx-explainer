export const metadata = { title: "API — Tx Explainer" };

const CURL = `curl "https://YOUR_HOST/api/v1/explain?network=base&hash=0xe4c3…37e6" \\
  -H "x-api-key: YOUR_KEY"`;
const RES = `{
  "network": "base",
  "status": "success",
  "kind": "swap",
  "headline": "0xb66d…25e5 swapped 35.963637 INDY for 19.602404 USDC via Uniswap Universal Router.",
  "flows": [
    { "direction": "out", "asset": { "kind": "erc20", "symbol": "INDY", "decimals": 18, "address": "0x6d21…1cec" }, "amount": "35963637076047226130", "formatted": "35.963637", "counterparties": [] },
    { "direction": "in",  "asset": { "kind": "erc20", "symbol": "USDC", "decimals": 6,  "address": "0x8335…2913" }, "amount": "19602404", "formatted": "19.602404", "counterparties": [] }
  ],
  "approvals": [],
  "fee": { "amount": "800000000000", "formatted": "0.0000008", "symbol": "ETH", "includesL1Fee": true },
  "warnings": [],
  "confidence": "high"
}`;

export default function Docs() {
  return (
    <>
      <h1>API</h1>
      <p className="lead">One endpoint. Facts are decoded deterministically from logs, receipts and calldata.</p>
      <div className="card"><h2>Request</h2>
        <pre>GET /api/v1/explain?hash=&lt;tx hash&gt;[&amp;network=&lt;id&gt;][&amp;perspective=&lt;address&gt;]</pre>
        <dl>
          <dt>hash</dt><dd>Required. 0x + 64 hex.</dd>
          <dt>network</dt><dd>ethereum, base, arbitrum, optimism or polygon. Omit to auto-detect (slower).</dd>
          <dt>perspective</dt><dd>Explain the transaction for this address (default: the sender).</dd>
          <dt>auth</dt><dd><span className="mono">x-api-key</span> or <span className="mono">Authorization: Bearer</span> when the server sets <span className="mono">API_KEYS</span>.</dd>
        </dl>
        <pre>{CURL}</pre>
      </div>
      <div className="card"><h2>Response</h2><pre>{RES}</pre>
        <p className="small" style={{ marginBottom: 0 }}><b>kind</b> is one of swap, transfer-out, transfer-in, approval, mint, nft-purchase, wrap, unwrap, deploy, contract-call, failed. <b>confidence</b> is &quot;medium&quot; when part of the effect isn&apos;t visible in logs. Always show <b>warnings</b> to end users.</p>
      </div>
      <div className="card"><h2>Errors</h2>
        <p style={{ margin: 0 }}>JSON <span className="mono">{`{ "error": { "code", "message" } }`}</span> with status 400 (invalid_hash, unsupported_network, missing_hash), 401, 404 (not_found), 409 (pending), 429 (rate_limited; default 30/min), 502 (rpc_error).</p>
      </div>
    </>
  );
}
