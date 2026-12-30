import { ethers } from "ethers";
import { BASE_CHAIN_ID, DEFAULT_RPC } from "./config";

export type WalletMode = "burner" | "browser";
type Injected = ethers.providers.ExternalProvider & { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };

const field = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";

export const rpcUrl = () => field("inRpc") || DEFAULT_RPC;
export const readProvider = () => new ethers.providers.StaticJsonRpcProvider(rpcUrl(), BASE_CHAIN_ID);

export async function getSigner(mode: WalletMode): Promise<{ signer: ethers.Signer; address: string }> {
  if (mode === "burner") {
    const key = field("inPk");
    if (!key) throw new Error("Paste a burner private key in Wallet & Pool first.");
    const provider = readProvider();
    if (Number(await provider.send("eth_chainId", [])) !== BASE_CHAIN_ID) throw new Error("The RPC endpoint is not Base mainnet.");
    const signer = new ethers.Wallet(key, provider);
    return { signer, address: signer.address };
  }
  const injected = (window as unknown as { ethereum?: Injected }).ethereum;
  if (!injected) throw new Error("No browser wallet found. Open the app in a tab with a wallet extension, or use a burner key.");
  await injected.request({ method: "eth_requestAccounts" });
  if (Number(await injected.request({ method: "eth_chainId" })) !== BASE_CHAIN_ID) {
    await injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] });
  }
  const signer = new ethers.providers.Web3Provider(injected, "any").getSigner();
  return { signer, address: await signer.getAddress() };
}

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
