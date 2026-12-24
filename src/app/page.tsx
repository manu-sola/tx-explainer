import { NETWORKS } from "@/lib/networks";
import { explainAction } from "./actions";
import Link from "next/link";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1>What did this transaction actually do?</h1>
      <p className="lead">Paste a transaction hash. Get a plain-English receipt: what moved, what you approved, what it cost.</p>
      {error && <div className="err" style={{ marginBottom: 14 }}>{error}</div>}
      <form className="card search" action={explainAction}>
        <div className="row">
          <input className="grow" name="q" placeholder="0x… transaction hash (or explorer link)" required autoFocus spellCheck={false} />
          <select name="network" defaultValue="auto" aria-label="Network">
            <option value="auto">Auto-detect network</option>
            {Object.values(NETWORKS).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
          <button className="btn" type="submit">Explain</button>
        </div>
        <input name="perspective" placeholder="Explain for a specific wallet (optional, 0x…)" spellCheck={false} />
      </form>
      <p className="examples">
        Haven&apos;t signed yet? <Link href="/preview">Check it first →</Link><br />
        Facts are decoded from the chain&apos;s own logs, not guessed. Supports Ethereum, Base, Arbitrum, Optimism and Polygon. <Link href="/docs">Use the API →</Link>
      </p>
    </>
  );
}
