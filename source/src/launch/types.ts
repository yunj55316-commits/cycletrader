export type NetworkId = "base" | "solana" | "bnb" | "eth";
export type WalletMode = "burner" | "browser";
export type LaunchStep = "pin" | "wallet" | "approve" | "simulate" | "send" | "confirm" | "done";

export type LaunchResult = { coin: string; tx: string; bought: string; creator: string };

/** What an adapter needs from the page. Nothing here is saved. */
export type Ctx = {
  mode: WalletMode;
  /** Burner key, only used in burner mode. */
  key: string;
  rpc: string;
  step: (step: LaunchStep, tx?: string) => void;
  log: (text: string) => void;
};

/** Fields every network shares. */
export type CoinInfo = {
  name: string;
  symbol: string;
  description: string;
  website: string;
  twitter: string;
  telegram: string;
};
