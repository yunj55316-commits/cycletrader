import { ethers } from "ethers";
import type { Ctx } from "./types";
import { evmWallet } from "../wallet/kit";

type Injected = ethers.providers.ExternalProvider & { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };

/** Signer on the wanted chain, from a burner key or the browser wallet. */
export async function evmSigner(chainId: number, chain: string, ctx: Ctx) {
  if (ctx.mode === "burner") {
    if (!ctx.key) throw new Error("Paste a burner private key first.");
    const provider = new ethers.providers.StaticJsonRpcProvider(ctx.rpc, chainId);
    if (Number(await provider.send("eth_chainId", [])) !== chainId) throw new Error(`The RPC endpoint is not ${chain}.`);
    const signer = new ethers.Wallet(ctx.key, provider);
    return { signer: signer as ethers.Signer, address: signer.address, provider: provider as ethers.providers.Provider };
  }
  const injected = (await evmWallet()) as unknown as Injected;
  if (Number(await injected.request({ method: "eth_chainId" })) !== chainId)
    await injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ethers.utils.hexValue(chainId) }] });
  const provider = new ethers.providers.Web3Provider(injected, chainId);
  const signer = provider.getSigner();
  return { signer: signer as ethers.Signer, address: await signer.getAddress(), provider: provider as ethers.providers.Provider };
}
