import { describe, expect, it } from "vitest";
import { explain, formatTokenAmount, type RawLog, type RawTx } from "../src/lib/explain.ts";
import { encodeAbiParameters } from "viem";

const A = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"; // the wallet
const B = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const USDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"; // Base USDC
const WETH = "0x4200000000000000000000000000000000000006"; // Base WETH
const NFT = "0xcccccccccccccccccccccccccccccccccccccccc";
const ROUTER = "0x2626664c2603336e57b271c5c0b26f421741e481"; // Uniswap V3 Router 2 on Base
const UNKNOWN = "0xdddddddddddddddddddddddddddddddddddddddd";
const ZERO = "0x0000000000000000000000000000000000000000";

const T_TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const T_APPROVAL = "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925";
const T_APPROVAL_ALL = "0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31";
const T_BATCH = "0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb";
const T_DEPOSIT = "0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c";

const pad = (a: string) => "0x" + "0".repeat(24) + a.slice(2);
const num = (n: bigint) => "0x" + n.toString(16).padStart(64, "0");
let li = 0;
const log = (address: string, topics: string[], data = "0x"): RawLog => ({ address, topics, data, logIndex: li++ });
const erc20 = (token: string, from: string, to: string, v: bigint) => log(token, [T_TRANSFER, pad(from), pad(to)], num(v));
const nft = (token: string, from: string, to: string, id: bigint) => log(token, [T_TRANSFER, pad(from), pad(to), num(id)]);

const meta = {
  [USDC]: { symbol: "USDC", decimals: 6 },
  [WETH]: { symbol: "WETH", decimals: 18 },
  [NFT]: { symbol: "APES", decimals: 0 },
};

const base = (o: Partial<RawTx> = {}): RawTx => ({
  network: "base", hash: "0x" + "1".repeat(64), from: A, to: ROUTER, value: 0n, input: "0x",
  status: "success", blockNumber: 100n, timestamp: 1_760_000_000, gasUsed: 100_000n, effectiveGasPrice: 1_000_000_000n,
  logs: [], ...o,
});

describe("formatTokenAmount", () => {
  it("formats sensibly", () => {
    expect(formatTokenAmount(1_250_500_000n, 6)).toBe("1,250.5");
    expect(formatTokenAmount(1n, 18)).toBe("<0.000001");
    expect(formatTokenAmount(0n, 18)).toBe("0");
  });
});

describe("explain", () => {
  it("explains a plain stablecoin send", () => {
    const e = explain(base({ to: USDC, input: "0xa9059cbb" + "0".repeat(120), logs: [erc20(USDC, A, B, 100_000_000n)] }), meta);
    expect(e.kind).toBe("transfer-out");
    expect(e.headline).toBe("0xaaaa…aaaa sent 100 USDC to 0xbbbb…bbbb.");
    expect(e.method).toEqual({ selector: "0xa9059cbb", name: "transfer" });
    expect(e.fee.formatted).toBe("0.0001");
    expect(e.warnings).toEqual([]);
  });

  it("explains a swap with a labelled router and net amounts", () => {
    const e = explain(base({ logs: [erc20(USDC, A, UNKNOWN, 100_000_000n), erc20(WETH, UNKNOWN, A, 40_000_000_000_000_000n)] }), meta);
    expect(e.kind).toBe("swap");
    expect(e.headline).toBe("0xaaaa…aaaa swapped 100 USDC for 0.04 WETH via Uniswap V3 Router 2.");
    expect(e.flows).toHaveLength(2);
  });

  it("nets multiple hops into one flow per asset", () => {
    const e = explain(base({ logs: [erc20(USDC, A, UNKNOWN, 60_000_000n), erc20(USDC, A, B, 40_000_000n), erc20(WETH, UNKNOWN, A, 1n * 10n ** 16n)] }), meta);
    const out = e.flows.find((f) => f.direction === "out")!;
    expect(out.formatted).toBe("100");
    expect(out.counterparties).toHaveLength(2);
  });

  it("infers native proceeds from the sender's balance change, and flags it", () => {
    // sold 100 USDC, received 0.04 ETH internally; fee 0.0001 ETH => delta = 0.04 - 0.0001
    const e = explain(base({ logs: [erc20(USDC, A, UNKNOWN, 100_000_000n)], senderNativeDelta: 40_000_000_000_000_000n - 100_000_000_000_000n }), meta);
    expect(e.kind).toBe("swap");
    expect(e.headline).toContain("for 0.04 ETH");
    expect(e.flows.find((f) => f.direction === "in")!.inferred).toBe(true);
    expect(e.warnings.some((w) => /inferred/.test(w))).toBe(true);
  });

  it("does not trust the balance delta when the sender has other txs in the block", () => {
    const e = explain(base({ logs: [erc20(USDC, A, UNKNOWN, 100_000_000n)], senderNativeDelta: 5n * 10n ** 18n, senderHasOtherTxInBlock: true }), meta);
    expect(e.kind).toBe("transfer-out");
  });

  it("flags unlimited ERC-20 approvals", () => {
    const e = explain(base({ to: USDC, logs: [log(USDC, [T_APPROVAL, pad(A), pad(UNKNOWN)], num((1n << 256n) - 1n))] }), meta);
    expect(e.kind).toBe("approval");
    expect(e.headline).toContain("unlimited amount of USDC");
    expect(e.warnings.join(" ")).toMatch(/Unlimited USDC approval/);
    expect(e.warnings.join(" ")).toMatch(/unrecognised contract/);
  });

  it("recognises a revoke", () => {
    const e = explain(base({ to: USDC, logs: [log(USDC, [T_APPROVAL, pad(A), pad(ROUTER)], num(0n))] }), meta);
    expect(e.headline).toBe("0xaaaa…aaaa revoked Uniswap V3 Router 2's permission to spend USDC.");
    expect(e.warnings).toEqual([]);
  });

  it("warns on setApprovalForAll", () => {
    const e = explain(base({ to: NFT, logs: [log(NFT, [T_APPROVAL_ALL, pad(A), pad(UNKNOWN)], num(1n))] }), meta);
    expect(e.headline).toContain("ALL of their APES NFTs");
    expect(e.warnings[0]).toMatch(/every NFT/);
  });

  it("explains a failed transaction with the revert reason and still reports the fee", () => {
    const e = explain(base({ status: "reverted", revertReason: "Too little received", logs: [] }), meta);
    expect(e.kind).toBe("failed");
    expect(e.headline).toBe("Failed transaction: Too little received. Nothing moved, but 0xaaaa…aaaa still paid 0.0001 ETH in fees.");
    expect(e.flows).toEqual([]);
  });

  it("explains an NFT mint and an NFT purchase", () => {
    const mint = explain(base({ to: NFT, logs: [nft(NFT, ZERO, A, 42n)] }), meta);
    expect(mint.kind).toBe("mint");
    expect(mint.headline).toBe("0xaaaa…aaaa minted APES #42.");
    const buy = explain(base({ to: NFT, value: 2n * 10n ** 17n, logs: [nft(NFT, B, A, 7n)] }), meta);
    expect(buy.kind).toBe("nft-purchase");
    expect(buy.headline).toBe("0xaaaa…aaaa paid 0.2 ETH and received APES #7.");
  });

  it("explains ETH wrapping", () => {
    const e = explain(base({ to: WETH, value: 10n ** 18n, logs: [log(WETH, [T_DEPOSIT, pad(A)], num(10n ** 18n)), erc20(WETH, ZERO, A, 10n ** 18n)] }), meta);
    expect(e.kind).toBe("wrap");
    expect(e.headline).toBe("0xaaaa…aaaa wrapped 1 ETH into WETH.");
  });

  it("decodes ERC-1155 batch transfers", () => {
    const data = encodeAbiParameters([{ type: "uint256[]" }, { type: "uint256[]" }], [[1n, 2n], [3n, 4n]]);
    const e = explain(base({ to: NFT, logs: [log(NFT, [T_BATCH, pad(B), pad(ZERO), pad(A)], data)] }), meta);
    expect(e.flows.map((f) => [f.asset.tokenId, f.amount])).toEqual([["1", "3"], ["2", "4"]]);
    expect(e.kind).toBe("mint");
  });

  it("can explain from the receiver's perspective", () => {
    const e = explain(base({ to: USDC, logs: [erc20(USDC, A, B, 25_000_000n)] }), meta, B);
    expect(e.kind).toBe("transfer-in");
    expect(e.headline).toBe("0xbbbb…bbbb received 25 USDC from 0xaaaa…aaaa.");
  });

  it("adds the OP-stack L1 fee to the total", () => {
    const e = explain(base({ l1Fee: 50_000_000_000_000n, logs: [] }), meta);
    expect(e.fee.amount).toBe((100_000n * 1_000_000_000n + 50_000_000_000_000n).toString());
    expect(e.fee.includesL1Fee).toBe(true);
  });

  it("says plainly when nothing visible moved instead of inventing a story", () => {
    const e = explain(base({ to: UNKNOWN, input: "0x12345678" }), meta);
    expect(e.kind).toBe("contract-call");
    expect(e.confidence).toBe("medium");
    expect(e.headline).toContain("No tokens moved to or from this wallet");
  });

  it("survives malformed logs by downgrading confidence", () => {
    const bad = log(WETH, ["0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb", pad(B), pad(ZERO), pad(A)], "0x1234");
    const e = explain(base({ logs: [bad] }), meta);
    expect(e.confidence).toBe("medium");
  });
});

describe("explain: details", () => {
  it("does not repeat the token symbol for a limited approval", () => {
    const e = explain(base({ to: USDC, logs: [log(USDC, [T_APPROVAL, pad(A), pad(ROUTER)], num(2_000_000_000n))] }), meta);
    expect(e.headline).toBe("0xaaaa…aaaa allowed Uniswap V3 Router 2 to spend 2,000 USDC.");
  });

  it("flags a token that calls itself USDC but isn't the canonical contract", () => {
    const FAKE = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
    const e = explain(base({ logs: [erc20(FAKE, B, A, 5_000_000n)] }), { [FAKE]: { symbol: "USDC", decimals: 6 } });
    expect(e.warnings.join(" ")).toMatch(/calls itself USDC but is not the official USDC/);
    const real = explain(base({ logs: [erc20(USDC, B, A, 5_000_000n)] }), meta);
    expect(real.warnings).toEqual([]);
  });
});

describe("explain: perspective that is not the sender", () => {
  it("says the address didn't send the tx instead of claiming it made the call", () => {
    const e = explain(base({ to: UNKNOWN, input: "0x3593564c00" }), meta, B);
    expect(e.headline).toBe("0xbbbb…bbbb did not send this transaction (0xaaaa…aaaa called execute on contract 0xdddd…dddd) and no tokens moved to or from 0xbbbb…bbbb.");
  });
});
