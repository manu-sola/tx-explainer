import type { Metadata } from "next";
import { NETWORKS } from "@/lib/networks";
import { PreviewForm } from "./form";

export const metadata: Metadata = { title: "What am I signing? · Tx Explainer", description: "Paste a wallet request and see what it would do before you sign it." };

export default function PreviewPage() {
  return (
    <>
      <h1>What am I signing?</h1>
      <p className="lead">Paste a wallet request to see what it would do. It runs as a simulation: nothing is sent, and you never enter a key.</p>
      <PreviewForm networks={Object.values(NETWORKS).map(({ id, name }) => ({ id, name }))} />
    </>
  );
}
