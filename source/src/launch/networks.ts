import type { LaunchStep, NetworkId } from "./types";

export type Network = {
  id: NetworkId;
  chain: string;
  venue: string;
  /** The protocol whose contracts the launch actually calls. */
  engine: string;
  coin: string;
  color: string;
  rpc: string;
  /** One line under the network picker. */
  blurb: string;
  /** The fixed rules of this portal, shown before signing. */
  rules: string[];
  /** Longer text per cutscene stage. */
  detail: Record<LaunchStep, string>;
  tx: (hash: string) => string;
  links: (coin: string) => [string, string][];
};

const shared = {
  pin: "Your logo and metadata are uploaded to IPFS through your Pinata key. The coin points at these files for good.",
  done: "The chain confirmed the launch. Copy the address: it is the only thing that identifies your coin, since names and logos can be copied.",
};

export const NETWORKS: Record<NetworkId, Network> = {
  base: {
    id: "base", chain: "Base", venue: "Junkie Multicurve", engine: "Uniswap v4", coin: "ETH", color: "#4d8dff", rpc: "https://mainnet.base.org",
    blurb: "Locked pair, dev buy in the same transaction",
    rules: ["1B supply, 10M to the creator", "Three-stage curve, 1% pool fee", "Always paired with the locked token"],
    detail: {
      ...shared,
      wallet: "Connecting your wallet and checking that the RPC really is Base mainnet.",
      approve: "Approving exactly the dev-buy amount of the paired token, never an unlimited allowance.",
      simulate: "The whole launch is run against the chain without sending it. A revert stops here and costs nothing.",
      send: "Signing and broadcasting one transaction that creates the coin, opens the pool and makes your dev buy.",
      confirm: "Waiting for Base to include the transaction, then reading the new coin address from the factory event.",
    },
    tx: (h) => `https://basescan.org/tx/${h}`,
    links: (c) => [["BaseScan", `https://basescan.org/token/${c}`], ["Chart", `https://dexscreener.com/base/${c}`]],
  },
  solana: {
    id: "solana", chain: "Solana", venue: "Junkie SOL Curve", engine: "Meteora DBC", coin: "SOL", color: "#14f195", rpc: "https://solana-rpc.publicnode.com",
    blurb: "Dynamic bonding curve with the Base curve shape",
    rules: ["1B supply, 6 decimals, mint locked", "Base curve shape, 1% fee", "Moves to Meteora DAMM v2 at about 8.2× the start price, liquidity locked"],
    detail: {
      ...shared,
      wallet: "Connecting your Solana wallet and reading its SOL balance.",
      approve: "Creating your curve config on-chain. Solana needs no token approval, but the curve is its own account and costs a little rent.",
      simulate: "Each transaction is simulated by the RPC before it is sent. A failure stops here.",
      send: "Creating the mint and the bonding-curve pool, with your first buy in the same transaction.",
      confirm: "Waiting for the cluster to confirm the pool.",
    },
    tx: (h) => `https://solscan.io/tx/${h}`,
    links: (c) => [["Solscan", `https://solscan.io/token/${c}`], ["Chart", `https://dexscreener.com/solana/${c}`]],
  },
  bnb: {
    id: "bnb", chain: "BNB Chain", venue: "Junkie BNB Foundation", engine: "Genius.fun", coin: "BNB", color: "#f3ba2f", rpc: "https://bsc-dataseed.binance.org",
    blurb: "Foundation launch with fixed terms",
    rules: ["1B supply, config 0: terms cannot be changed", "2% curve fee, 0.002 BNB launch fee", "Graduates to PancakeSwap Infinity at 15 BNB"],
    detail: {
      ...shared,
      wallet: "Connecting your wallet on BNB Chain and reading the live launch fee.",
      approve: "BNB launches need no approval. The buy is paid as transaction value.",
      simulate: "Simulating the Genius factory call and reading how many coins your first buy would get.",
      send: "Signing the launch. The first 15 seconds carry a high buy fee for others; your bundled buy is exempt.",
      confirm: "Waiting for BNB Chain, then reading the token address from the TokenLaunched event.",
    },
    tx: (h) => `https://bscscan.com/tx/${h}`,
    links: (c) => [["Trade on Genius", `https://genius.fun/token/${c}`], ["BscScan", `https://bscscan.com/token/${c}`]],
  },
  eth: {
    id: "eth", chain: "Ethereum", venue: "Junkie ETH Market", engine: "sender.family", coin: "ETH", color: "#b48cff", rpc: "https://ethereum-rpc.publicnode.com",
    blurb: "Straight to a locked Uniswap v4 market",
    rules: ["1B supply, liquidity locked forever", "1% trade fee: 70% creator or holders, 30% protocol", "0.002 ETH launch fee. Contracts are unaudited"],
    detail: {
      ...shared,
      wallet: "Connecting your wallet on Ethereum mainnet and reading the live launch fee.",
      approve: "ETH-paired launches need no approval.",
      simulate: "Simulating launchV2 with your minimum output. A moved price or too-tight slippage stops here.",
      send: "Signing one transaction: the token, its Uniswap v4 position and your opening buy.",
      confirm: "Waiting for Ethereum. This can take a minute or more when gas is busy.",
    },
    tx: (h) => `https://etherscan.io/tx/${h}`,
    links: (c) => [["Trade on Sender", `https://sender.family/token/${c}`], ["Etherscan", `https://etherscan.io/token/${c}`]],
  },
};
