# Tx Explainer

Paste a transaction hash, get a plain-English receipt: what moved, what was approved, what it cost, and what to be careful about. Web app and JSON API share one core.

**Facts come from the chain, not from a model.** Every number is decoded from the transaction's logs, calldata and receipt. Nothing is generated or guessed. (An LLM layer, if you add one, should only *reword* the structured result.)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/explain-dark.png">
  <img src="docs/explain-light.png" width="640" alt="A real Uniswap swap on Base, explained: what was sent, what was received and the fee.">
</picture>

```
"0xb66d…25e5 swapped 35.963637 INDY for 19.602404 USDC via Uniswap Universal Router."
"0x8c46…1816 allowed 0x4857…c60b to spend 1,999.999999 USDC."   ⚠ unrecognised contract
"Failed transaction (the contract returned no error message). Nothing moved, but 0x1418…49e0 still paid 0.000001 ETH in fees."
```

## Before you sign

`/preview` answers "what am I signing?". Paste the request your wallet is showing and it simulates the transaction, or decodes the signature, and points out what could go wrong. Nothing is sent, and it never asks for a key.

<img src="docs/preview.gif" width="640" alt="Checking three requests: a plain USDC transfer, an unlimited approval and a signature that could drain the wallet.">

```
"You will let 0x1111…1111 spend unlimited USDC."                      danger: that's a personal wallet, not an app
"Signing lets 0x1111…1111 take unlimited USDC from your wallet."      danger: a free signature can drain you
"You will send 0.00001 ETH and receive 0.00001 WETH."                 no known red flags
```

It reads:

- **Transactions:** `eth_sendTransaction`, `wallet_sendCalls` batches and plain transaction objects. They run through `eth_simulateV1`, which the default public RPCs support, so no API key is needed.
- **Signatures:** ERC-2612 and DAI permits, Permit2, signed USDC-style transfers, Seaport orders and Safe transactions.
- **Messages:** sign-in requests, plain text and unreadable hashes.

It flags unlimited approvals, approvals to personal wallets, "claim" buttons that only send your ETH away, lookalike tokens, account delegation (EIP-7702), orders that pay you nothing, and fields that are shown but not signed.

"No known red flags" isn't a guarantee. A contract can behave differently in a simulation, prices can move before you sign, and unrecognised signature types get a caution rather than an explanation. This hasn't had a security audit.

## Run

```bash
npm install
npm run dev                                  # http://localhost:3000
npm run explain -- 0x<hash> base             # CLI, prints JSON
npm run preview -- request.json              # check a request before signing, prints JSON
npm test && npm run typecheck
```

## API

`GET /api/v1/explain?hash=<tx>[&network=<id>][&perspective=<address>]`

| param | |
|---|---|
| `hash` | required |
| `network` | `ethereum`, `base`, `arbitrum`, `optimism`, `polygon`; omit to auto-detect |
| `perspective` | explain the tx for this address (default: the sender) |

`POST /api/v1/preview` with `{ "request": …, "from"?: "0x…", "network"?: "base" }`. `request` is the wallet request, transaction or typed data. Returns `verdict` (`danger`, `caution` or `no-red-flags`), `headline`, `risks[]`, `flows[]`, `approvals[]`, `fee` and `notes[]`.

`GET /explain` returns `kind`, `headline`, `flows[]` (net movements with raw `amount` + `formatted`), `approvals[]`, `fee`, `warnings[]`, `confidence`, `method`, `to`, `explorerUrl`. See `/docs` in the app for a full example.

Errors are `{ "error": { "code", "message" } }`: `invalid_hash`/`unsupported_network`/`missing_hash` (400), `unauthorized` (401), `not_found` (404), `pending` (409), `rate_limited` (429), `rpc_error`/`archive_required` (502).

| env | |
|---|---|
| `API_KEYS` | comma-separated; if set, requests need `x-api-key` or `Authorization: Bearer` |
| `RATE_LIMIT_PER_MIN` | per key (or IP), default 30. In-memory: use Redis/Upstash if you run multiple instances |
| `ETHEREUM_RPC_URL`, `BASE_RPC_URL`, `ARBITRUM_RPC_URL`, `OPTIMISM_RPC_URL`, `POLYGON_RPC_URL` | RPC endpoints |

## What it understands

ERC-20 / ERC-721 / ERC-1155 transfers, ETH/WETH wrap & unwrap, ERC-20 approvals (including unlimited and revokes), `setApprovalForAll`, native value, contract deployments, reverted transactions (with the revert reason when the node reveals one), and total fees including the L1 data fee on Base/Optimism.

Classified as: swap, send, receive, approval, mint, NFT purchase, wrap/unwrap, deploy, failed, or generic contract call. When nothing visible moved it says so plainly and drops `confidence` to `medium`.

Warnings raised: unlimited approvals, approvals to unrecognised contracts, `setApprovalForAll`, tokens that call themselves USDC/USDT/DAI/WETH but aren't the canonical contract, and inferred values.

## Honest limits

- **Swaps are explained by net flows, not by protocol.** Works for any DEX/aggregator, but labels only a small hand-checked list of routers (`src/lib/known.ts`). Unknown ones show as `contract 0x…`.
- **Native ETH received via internal transfers isn't in any log.** It is inferred from the sender's balance change and flagged `inferred`. Skipped when the sender sent other txs in the same block. Needs historic state.
- **Free RPCs are limited.** They rate-limit, and non-archive nodes can't serve old receipts/state (`archive_required`) or answer unknown hashes slowly on some chains. Use a dedicated provider for production.
- **Multicall-heavy txs** with flows between third parties don't show up unless you pass a `perspective` that is involved.
- Token symbols are set by deployers; only the canonical-contract check above guards against lookalikes.
- Not covered yet: Solana/Bitcoin, internal-call tracing, protocol-specific decoding (LP positions, lending health), USD values.

## Layout

```
src/lib/explain.ts   pure decoder + classifier (no I/O, fully unit-tested)
src/lib/rpc.ts       viem fetch: tx, receipt, block, balances, token metadata
src/lib/request.ts   parses wallet requests into one shape
src/lib/preview.ts   pure "what am I signing?" rules (no I/O, unit-tested)
src/lib/service.ts   validation, network auto-detect, caching, error mapping
src/lib/known.ts     selectors, router labels, canonical tokens
src/app/             UI (/, /preview, /tx/[network]/[hash], /docs) and /api/v1
```

## License

MIT
