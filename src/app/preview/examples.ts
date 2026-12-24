// Real contracts, made-up requests. Nothing here is ever sent.
const HOLDER = "0x37305b1cd40574e4c5ce33f8e8306be057fd7341"; // a large public USDC holder on Ethereum (Sky PSM)
const USDC = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const STRANGER = "0x1111111111111111111111111111111111111111";
const word = (hex: string) => hex.replace(/^0x/, "").padStart(64, "0");

export const EXAMPLES: { name: string; request: object }[] = [
  { name: "Send 100 USDC", request: { method: "eth_sendTransaction", params: [{ chainId: "0x1", from: HOLDER, to: USDC, data: `0xa9059cbb${word(STRANGER)}${word((100_000_000).toString(16))}` }] } },
  { name: "Unlimited approval", request: { method: "eth_sendTransaction", params: [{ chainId: "0x1", from: HOLDER, to: USDC, data: `0x095ea7b3${word(STRANGER)}${"f".repeat(64)}` }] } },
  { name: "Wallet-draining signature", request: { method: "eth_signTypedData_v4", params: [HOLDER, {
    domain: { name: "USD Coin", version: "2", chainId: 1, verifyingContract: USDC },
    primaryType: "Permit",
    types: { Permit: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }, { name: "value", type: "uint256" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] },
    message: { owner: HOLDER, spender: STRANGER, value: `0x${"f".repeat(64)}`, nonce: 0, deadline: 1893456000 },
  }] } },
];
