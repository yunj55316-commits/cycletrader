import { ethers } from "ethers";
import { BASE_CHAIN_ID, DEFAULT_RPC } from "./base/config";

import type { WalletMode } from "./types";

const field = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";

export const rpcUrl = () => field("inRpc") || DEFAULT_RPC;
export const readProvider = () => new ethers.providers.StaticJsonRpcProvider(rpcUrl(), BASE_CHAIN_ID);

/** Burner transactions use Base's minimum priority fee; browser wallets choose their own. */
export async function fees(mode: WalletMode, provider: ethers.providers.Provider): Promise<ethers.Overrides> {
  if (mode !== "burner") return {};
  const block = await provider.getBlock("latest");
  const tip = ethers.BigNumber.from(1_000_000);
  return { maxPriorityFeePerGas: tip, maxFeePerGas: (block.baseFeePerGas ?? ethers.BigNumber.from(5_000_000)).mul(2).add(tip) };
}

export const errorText = (e: unknown) => {
  const x = e as { reason?: string; error?: { message?: string }; data?: { message?: string }; message?: string };
  return String(x?.error?.message || x?.data?.message || x?.reason || x?.message || e).slice(0, 220);
};
