import Link from "next/link";
import { ExplainError, explainTx } from "@/lib/service";
import { NETWORKS, short } from "@/lib/networks";
import type { Explanation, Flow } from "@/lib/explain";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = {
  swap: "Swap", "transfer-out": "Send", "transfer-in": "Receive", approval: "Approval", mint: "Mint", "nft-purchase": "NFT purchase",
  deploy: "Contract deployment", "contract-call": "Contract call", failed: "Failed", wrap: "Wrap", unwrap: "Unwrap",
};

function FlowRow({ f }: { f: Flow }) {
  const nft = f.asset.kind === "erc721" || f.asset.kind === "erc1155";
  return (
    <div className={`flow ${f.direction}`}>
      <div><span className="tag">{f.direction === "in" ? "RECEIVED" : "SENT"}</span>{f.counterparties.length > 0 && <span className="small">{f.direction === "in" ? "from" : "to"} {f.counterparties.map((c) => c.label ?? short(c.address)).join(", ")}</span>}</div>
      <div className="amt">{nft ? `${f.asset.kind === "erc1155" ? `${f.formatted}× ` : ""}${f.asset.symbol} #${f.asset.tokenId!.length > 10 ? f.asset.tokenId!.slice(0, 5) + "…" : f.asset.tokenId}` : `${f.direction === "in" ? "+" : "−"}${f.formatted} ${f.asset.symbol}`}{f.inferred && <span className="small"> (inferred)</span>}</div>
    </div>
  );
}

function Result({ e }: { e: Explanation }) {
  const net = NETWORKS[e.network];
  return (
    <>
      <div className="card">
        <span className={`badge ${e.status}`}>{e.status === "success" ? "Success" : "Failed"}</span>{" "}
        <span className="badge">{KIND[e.kind]}</span>{" "}
        <span className="badge">{net.name}</span>
        <div className="headline">{e.headline}</div>
        <div className="meta">{e.timestamp ? new Date(e.timestamp).toUTCString().replace("GMT", "UTC") : `Block ${e.block}`}{e.confidence === "medium" && " · partial information: some effects aren't visible in the logs"}</div>
      </div>
      {e.warnings.map((w, i) => <div key={i} className="warn">⚠ {w}</div>)}
      {e.flows.length > 0 && <div className="card"><h2>Asset movements for {short(e.perspective)}</h2>{e.flows.map((f, i) => <FlowRow key={i} f={f} />)}</div>}
      {e.approvals.length > 0 && (
        <div className="card"><h2>Permissions changed</h2>
          {e.approvals.map((a, i) => (
            <div className="flow" key={i}><div>{a.spender.label ?? <span className="mono">{short(a.spender.address)}</span>}<span className="small"> · {a.token.symbol}</span></div>
              <div className="amt" style={{ color: a.amount === "unlimited" ? "var(--out)" : a.amount === "revoked" ? "var(--in)" : undefined }}>{a.formatted}</div></div>
          ))}
        </div>
      )}
      <div className="card"><h2>Details</h2>
        <dl>
          <dt>Network fee</dt><dd>{e.fee.formatted} {e.fee.symbol}{e.fee.includesL1Fee && <span className="small"> (incl. L1 data fee)</span>}</dd>
          <dt>Sender</dt><dd className="mono">{(e.perspective)}</dd>
          <dt>Interacted with</dt><dd>{e.to ? <>{e.to.label && <b>{e.to.label} </b>}<span className="mono">{e.to.address}</span></> : "—  (contract creation)"}</dd>
          <dt>Method</dt><dd>{e.method ? `${e.method.name ?? "unknown"} (${e.method.selector})` : "plain value transfer"}</dd>
          <dt>Block</dt><dd>{e.block}</dd>
          <dt>Transaction</dt><dd className="mono">{e.hash}</dd>
        </dl>
        <p className="small" style={{ marginBottom: 0 }}><a href={e.explorerUrl} target="_blank" rel="noreferrer">View on explorer ↗</a> · <a href={`/api/v1/explain?hash=${e.hash}&network=${e.network}`}>JSON</a></p>
      </div>
    </>
  );
}

export default async function TxPage({ params, searchParams }: { params: Promise<{ network: string; hash: string }>; searchParams: Promise<{ perspective?: string }> }) {
  const { network, hash } = await params;
  const { perspective } = await searchParams;
  let result: Explanation | null = null;
  let error: string | null = null;
  try {
    result = await explainTx({ hash, network, perspective });
  } catch (e) {
    error = e instanceof ExplainError ? e.message : "Something went wrong reading the chain. Try again in a moment.";
    if (!(e instanceof ExplainError)) console.error(e);
  }
  return (
    <>
      {result ? <Result e={result} /> : <div className="err">{error}</div>}
      <p><Link href="/">← Explain another</Link></p>
    </>
  );
}
