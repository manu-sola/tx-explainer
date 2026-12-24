import { describe, expect, it } from "vitest";
import { previewMessage, previewTransaction, previewTypedData } from "../src/lib/preview.ts";
import { parseRequest, type WalletRequest } from "../src/lib/request.ts";
import type { AddressKind, Simulation } from "../src/lib/rpc.ts";

const ME = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const THEM = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const APP = "0xdddddddddddddddddddddddddddddddddddddddd";
const FAKE = "0xcccccccccccccccccccccccccccccccccccccccc";
const USDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const PERMIT2 = "0x000000000022d473030f116ddee9f6b43ac78ba3";
const MAX = (1n << 256n) - 1n;
const pad = (a: string) => "0x" + "0".repeat(24) + a.slice(2);
const num = (n: bigint) => "0x" + n.toString(16).padStart(64, "0");
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const APPROVAL = "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925";
const P2_APPROVAL = "0xda9fa7c1b00402c17d0161b249b1ab8bbec047c5a52207b9c112deffd817036b";
const meta = { [USDC]: { symbol: "USDC", decimals: 6 } };
const log = (address: string, topics: string[], data: string) => ({ address, topics, data, logIndex: 0 });
const sim = (o: Partial<Simulation> = {}): Simulation => ({ block: 5n, gasUsed: 50_000n, gasPrice: 10n ** 9n, logs: [], nativeTransfers: [], failure: null, ...o });
type Tx = Extract<WalletRequest, { kind: "transaction" }>;
type Typed = Extract<WalletRequest, { kind: "typed-data" }>;
const tx = (o: object) => parseRequest({ from: ME, ...o }) as Tx;
const run = (req: Tx, s: Simulation, kinds: Record<string, AddressKind> = {}, m: Parameters<typeof previewTransaction>[4] = meta) => previewTransaction("base", ME, req, s, m, kinds);
const levels = (p: { risks: { level: string }[] }) => p.risks.map((r) => r.level);

describe("parseRequest", () => {
  it("reads wallet requests, batches and bare transactions", () => {
    expect(parseRequest(`{"method":"eth_sendTransaction","params":[{"from":"${ME}","to":"${THEM}","value":"0x10","chainId":"0x2105"}]}`)).toMatchObject({ kind: "transaction", from: ME, chainId: 8453, calls: [{ to: THEM, value: 16n, data: "0x" }] });
    expect((parseRequest({ method: "wallet_sendCalls", params: [{ from: ME, chainId: "0x1", calls: [{ to: APP }, { to: THEM, data: "0x1234" }] }] }) as Tx).calls).toHaveLength(2);
    expect(tx({ to: THEM, value: "5", authorizationList: [{}] }).delegatesAccount).toBe(true);
  });
  it("keeps huge unquoted integers exact", () => {
    const r = parseRequest(`{"primaryType":"Permit","types":{},"domain":{},"message":{"value":${MAX}}}`) as Typed;
    expect(r.typed.message.value).toBe(MAX.toString());
  });
  it("accepts typed data as a nested string in either param order", () => {
    const t = JSON.stringify({ primaryType: "X", types: {}, domain: { chainId: 1 }, message: {} });
    for (const params of [[ME, t], [t, ME]]) expect(parseRequest({ method: "eth_signTypedData_v4", params })).toMatchObject({ kind: "typed-data", account: ME, chainId: 1 });
  });
  it("rejects malformed or ambiguous input", () => {
    for (const bad of ["{", "[]", {}, { to: "0x12" }, { to: THEM, value: "-1" }, { to: THEM, value: 1.5 }, { to: THEM, data: "0x123" }, { to: THEM, data: "0x12", input: "0x34" }, { method: "eth_accounts" }]) expect(() => parseRequest(bad)).toThrow();
  });
});

describe("previewTransaction", () => {
  it("passes a plain token send without red flags", () => {
    const p = run(tx({ to: USDC, data: "0xa9059cbb" + pad(THEM).slice(2) + num(100_000_000n).slice(2) }), sim({ logs: [log(USDC, [TRANSFER, pad(ME), pad(THEM)], num(100_000_000n))] }), { [USDC]: "contract" });
    expect(p).toMatchObject({ verdict: "no-red-flags", headline: "You will send 100 USDC to 0xbbbb…bbbb.", fee: { excludesL1Fee: true } });
  });
  it("shows ETH received inside a swap exactly, not as an estimate", () => {
    const p = run(tx({ to: APP, data: "0x12345678" }), sim({ logs: [log(USDC, [TRANSFER, pad(ME), pad(APP)], num(5_000_000n))], nativeTransfers: [{ from: APP, to: ME, value: 10n ** 15n }] }), { [APP]: "contract" });
    expect(p.headline).toBe("You will send 5 USDC and receive 0.001 ETH.");
    expect(p.flows.some((f) => f.inferred)).toBe(false);
    expect(p.verdict).toBe("no-red-flags");
  });
  it("counts wrapping as an even exchange, whether or not WETH also emits a Transfer", () => {
    const WETH = "0x4200000000000000000000000000000000000006";
    const m = { [WETH]: { symbol: "WETH", decimals: 18 } };
    const deposit = log(WETH, ["0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c", pad(ME)], num(10n ** 18n));
    const mint = log(WETH, [TRANSFER, pad("0x" + "0".repeat(40)), pad(ME)], num(10n ** 18n));
    for (const logs of [[deposit], [mint, deposit]]) {
      const p = run(tx({ to: WETH, value: "1000000000000000000", data: "0xd0e30db0" }), sim({ logs, nativeTransfers: [{ from: ME, to: WETH, value: 10n ** 18n }] }), { [WETH]: "contract" }, m);
      expect(p).toMatchObject({ verdict: "no-red-flags", headline: "You will send 1 ETH and receive 1 WETH." });
    }
  });
  it("treats an approval to a personal wallet as danger, even for a small amount", () => {
    const p = run(tx({ to: USDC, data: "0x095ea7b3" }), sim({ logs: [log(USDC, [APPROVAL, pad(ME), pad(THEM)], num(1_000_000n))] }), { [USDC]: "contract", [THEM]: "wallet" });
    expect(p.verdict).toBe("danger");
    expect(p.risks[0].text).toContain("personal wallet");
  });
  it("flags unlimited approvals: danger if unknown, caution if recognised, none if revoked", () => {
    const go = (spender: string, v: bigint) => run(tx({ to: USDC, data: "0x095ea7b3" }), sim({ logs: [log(USDC, [APPROVAL, pad(ME), pad(spender)], num(v))] }), { [USDC]: "contract", [spender]: "contract" }).verdict;
    expect([go(APP, MAX), go(PERMIT2, MAX), go(APP, 0n)]).toEqual(["danger", "caution", "no-red-flags"]);
  });
  it("sees Permit2's own approvals", () => {
    const p = run(tx({ to: PERMIT2, data: "0x87517c45" }), sim({ logs: [log(PERMIT2, [P2_APPROVAL, pad(ME), pad(USDC), pad(APP)], num((1n << 160n) - 1n) + num(9n).slice(2))] }), { [PERMIT2]: "contract", [APP]: "contract" });
    expect(p.headline).toBe("You will let 0xdddd…dddd spend unlimited USDC.");
    expect(p.verdict).toBe("danger");
  });
  it("catches a fake 'claim' that just sends ETH to a wallet", () => {
    const p = run(tx({ to: THEM, value: "0xde0b6b3a7640000", data: "0x4e71d92d" }), sim({ nativeTransfers: [{ from: ME, to: THEM, value: 10n ** 18n }] }), { [THEM]: "wallet" });
    expect(p.verdict).toBe("danger");
    expect(p.risks[0].text).toContain('"claim" does nothing');
  });
  it("warns about sending tokens to the token contract, lookalikes and unknown decimals", () => {
    expect(run(tx({ to: USDC, data: "0xa9059cbb" + pad(USDC).slice(2) + num(1n).slice(2) }), sim()).verdict).toBe("danger");
    const fake = sim({ logs: [log(FAKE, [TRANSFER, pad(APP), pad(ME)], num(1n))] });
    expect(run(tx({ to: APP, data: "0x12345678" }), fake, {}, { [FAKE]: { symbol: "USDC", decimals: 6 } }).verdict).toBe("danger");
    expect(run(tx({ to: APP, data: "0x12345678" }), fake, {}, {}).risks[0].text).toContain("decimals");
  });
  it("never reports a failing or delegating transaction as fine", () => {
    const failed = run(tx({ to: APP, data: "0x12345678" }), sim({ failure: { index: 0, reason: "TRADE_EXPIRED" } }));
    expect(failed).toMatchObject({ verdict: "caution", headline: "This transaction will probably fail." });
    expect(failed.risks[0].text).toContain("TRADE_EXPIRED");
    expect(run(tx({ to: THEM, value: "1", authorizationList: [{}] }), sim()).verdict).toBe("danger");
  });
  it("cautions when an unknown call has no visible effect", () => {
    expect(levels(run(tx({ to: APP, data: "0x12345678" }), sim(), { [APP]: "contract" }))).toEqual(["caution"]);
  });
});

describe("previewTypedData", () => {
  const F = (...names: string[]) => names.map((name) => ({ name, type: "uint256" }));
  const typed = (primaryType: string, message: Record<string, unknown>, verifyingContract = USDC) => ({ domain: { chainId: 8453, verifyingContract }, primaryType, types: { [primaryType]: F(...Object.keys(message)) }, message });
  const go = (t: ReturnType<typeof typed>, kinds: Record<string, AddressKind> = {}) => previewTypedData("base", ME, t, meta, kinds);

  it("explains an unlimited Permit as the loss it could be", () => {
    const p = go(typed("Permit", { owner: ME, spender: THEM, value: MAX.toString(), nonce: 0, deadline: 1893456000 }), { [THEM]: "wallet" });
    expect(p.verdict).toBe("danger");
    expect(p.headline).toMatch(/^Signing lets 0xbbbb…bbbb take unlimited USDC from your wallet\./);
  });
  it("understands DAI-style and revoking permits", () => {
    expect(go(typed("Permit", { holder: ME, spender: APP, nonce: 0, expiry: 0, allowed: true })).details).toContainEqual({ label: "USDC permission ends", value: "never" });
    expect(go(typed("Permit", { holder: ME, spender: APP, nonce: 0, expiry: 0, allowed: false }))).toMatchObject({ verdict: "no-red-flags", headline: "Signing removes 0xdddd…dddd's permission to spend USDC." });
  });
  it("reads every token in a Permit2 batch and rejects impostor contracts", () => {
    const msg = { details: [{ token: USDC, amount: "1000000", expiration: 1893456000 }, { token: USDC, amount: ((1n << 160n) - 1n).toString(), expiration: 1893456000 }], spender: APP, sigDeadline: 1 };
    const p = go(typed("PermitBatch", msg, PERMIT2));
    expect(p.approvals.map((a) => a.formatted)).toEqual(["1 USDC", "unlimited"]);
    expect(p.risks.some((r) => r.text.includes("different contract"))).toBe(false);
    expect(go(typed("PermitBatch", msg, APP)).risks.some((r) => r.text.includes("different contract"))).toBe(true);
  });
  it("spots a marketplace order that pays you nothing", () => {
    const offer = [{ itemType: 2, token: APP, identifierOrCriteria: "7", startAmount: "1", endAmount: "1" }];
    const pay = (recipient: string, amt = "1000000000000000000") => [{ itemType: 0, token: "0x" + "0".repeat(40), identifierOrCriteria: "0", startAmount: amt, endAmount: amt, recipient }];
    expect(go(typed("OrderComponents", { offerer: ME, offer, consideration: pay(THEM) })).verdict).toBe("danger");
    expect(go(typed("OrderComponents", { offerer: ME, offer, consideration: pay(ME, "0") })).verdict).toBe("danger");
    expect(go(typed("OrderComponents", { offerer: ME, offer, consideration: pay(ME) })).headline).toBe("Signing offers 0xdddd…dddd #7 for at least 1 ETH. Anyone can accept.");
  });
  it("covers signed transfers and Safe delegatecalls", () => {
    expect(go(typed("TransferWithAuthorization", { from: ME, to: THEM, value: "2500000", validAfter: 0, validBefore: 1893456000, nonce: "0x0" })).headline).toContain("sends 2.5 USDC to 0xbbbb…bbbb");
    expect(go(typed("SafeTx", { to: APP, value: 0, data: "0x", operation: 1 })).verdict).toBe("danger");
  });
  it("is wary of fields that aren't signed, missing types and unknown requests", () => {
    const t = typed("Mystery", { a: 1 });
    expect(levels(go(t))).toEqual(["caution"]);
    expect(go({ ...t, message: { a: 1, note: "safe!" } }).verdict).toBe("danger");
    expect(go({ ...t, types: {} }).verdict).toBe("danger");
  });
});

describe("previewMessage", () => {
  const msg = (method: string, params: unknown[]) => previewMessage(parseRequest({ method, params }) as Extract<WalletRequest, { kind: "message" }>);
  it("separates readable text, logins and blind hashes", () => {
    expect(msg("personal_sign", ["0x68656c6c6f", ME])).toMatchObject({ verdict: "no-red-flags", details: [{ label: "Message", value: "hello" }] });
    expect(msg("personal_sign", ["app.xyz wants you to sign in with your Ethereum account:\n0x", ME]).headline).toBe("Signing logs you in to app.xyz.");
    expect(msg("eth_sign", [ME, num(7n)]).verdict).toBe("danger");
    expect(msg("personal_sign", [num(7n), ME]).verdict).toBe("danger");
  });
});
