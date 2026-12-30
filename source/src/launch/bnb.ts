import { ethers } from "ethers";
import { evmSigner } from "./evm";
import type { CoinInfo, Ctx, LaunchResult } from "./types";

// Genius.fun "Foundation" stack (BNB Chain). https://genius.fun/docs/integrate
export const GENIUS_FACTORY = "0x37eE8AeE29C5efd3C1A7edA6dF3F510779928a37";
export const GENIUS_ROUTER = "0xd8b71b46498A36A4607EAb5C735BeE1DAb7F263d";
const MAX_FEE = ethers.utils.parseEther("0.01");

const PARAMS =
  "tuple(string name,string symbol,string logo,string description,tuple(string twitter,string telegram,string discord,string website,string farcaster) socials,address creatorFeeRecipient,uint16 creatorTaxBps,bool buybackEnabled,bytes32 expectedEconomics,bytes32 salt)";
const EVENT = "event TokenLaunched(address indexed token,address indexed curve,address indexed deployer,address pairToken,uint256 launchConfigId,uint256 graduationThreshold)";
const FACTORY_ABI = [
  `function launchToken(${PARAMS} params,uint256 configId,address pairToken,bool toFoundation) payable returns (address token,address curve)`,
  "function launchFee() view returns (uint256)",
  "function launchEnabled() view returns (bool)",
  "function previewLaunchEconomics(uint256 configId,address pairToken) view returns (bytes32)",
  EVENT,
];
const ROUTER_ABI = [
  `function launchAndBuy(${PARAMS} params,uint256 configId,address pairToken,uint256 quoteIn,uint256 minimum,address recipient,bool toFoundation) payable returns (address token,address curve,uint256 tokensOut)`,
];

export type BnbInput = CoinInfo & { logo: string; devBuy: string; slippage: number; payout: string };

export async function launchBnb(f: BnbInput, ctx: Ctx): Promise<LaunchResult> {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  if (bytes(f.name) > 64 || bytes(f.symbol) > 16) throw new Error("Genius allows 64 bytes for the name and 16 for the ticker.");
  if (bytes(f.description) > 2048) throw new Error("The description is too long for Genius (2048 bytes).");

  ctx.step("wallet");
  const { signer, address, provider } = await evmSigner(56, "BNB Chain", ctx);
  const factory = new ethers.Contract(GENIUS_FACTORY, FACTORY_ABI, signer);
  const [enabled, fee, economics, balance] = await Promise.all([
    factory.launchEnabled(),
    factory.launchFee() as Promise<ethers.BigNumber>,
    factory.previewLaunchEconomics(0, ethers.constants.AddressZero),
    signer.getBalance(),
  ]);
  if (!enabled) throw new Error("Genius has launches switched off right now.");
  if (fee.gt(MAX_FEE)) throw new Error(`The launch fee is unexpectedly high (${ethers.utils.formatEther(fee)} BNB). Not signing.`);
  const buy = ethers.utils.parseEther(f.devBuy || "0");
  const value = fee.add(buy);
  if (balance.lte(value)) throw new Error(`You need more than ${ethers.utils.formatEther(value)} BNB plus gas.`);
  ctx.log(`wallet ${address.slice(0, 10)}… · ${Number(ethers.utils.formatEther(balance)).toFixed(4)} BNB · fee ${ethers.utils.formatEther(fee)} BNB`);

  const params = {
    name: f.name, symbol: f.symbol, logo: f.logo, description: f.description,
    socials: { twitter: f.twitter, telegram: f.telegram, discord: "", website: f.website, farcaster: "" },
    creatorFeeRecipient: f.payout || address,
    creatorTaxBps: 0,
    // the factory's current fee policy rejects launches with this off
    buybackEnabled: true,
    expectedEconomics: economics,
    salt: ethers.utils.hexlify(ethers.utils.randomBytes(32)),
  };

  ctx.step("simulate");
  const withBuy = buy.gt(0);
  const target = withBuy ? new ethers.Contract(GENIUS_ROUTER, ROUTER_ABI, signer) : factory;
  const method = withBuy ? "launchAndBuy" : "launchToken";
  const args = (min: ethers.BigNumber) =>
    withBuy ? [params, 0, ethers.constants.AddressZero, buy, min, address, false] : [params, 0, ethers.constants.AddressZero, false];
  const sim = await target.callStatic[method](...args(ethers.BigNumber.from(1)), { value });
  const bought: ethers.BigNumber = withBuy ? sim.tokensOut : ethers.constants.Zero;
  const min = bought.mul(10000 - Math.round(f.slippage * 100)).div(10000);
  const safeMin = min.gt(0) ? min : ethers.BigNumber.from(1);
  if (withBuy) ctx.log(`simulation ok · first buy ≈ ${Number(ethers.utils.formatEther(bought)).toLocaleString("en-US", { maximumFractionDigits: 0 })} ${f.symbol}`);
  else ctx.log("simulation ok");

  ctx.step("send");
  const gas: ethers.BigNumber = await target.estimateGas[method](...args(safeMin), { value });
  // BNB Chain gas is far below ethers' default priority fee, so burner transactions use the node's gas price
  const price = ctx.mode === "burner" ? { gasPrice: await provider.getGasPrice() } : {};
  const tx = await target[method](...args(safeMin), { value, gasLimit: gas.mul(125).div(100), ...price });
  ctx.step("confirm", tx.hash);
  const receipt = await provider.waitForTransaction(tx.hash, 1);
  if (receipt.status !== 1) throw new Error("The transaction reverted. No token was created.");
  const events = new ethers.utils.Interface([EVENT]);
  const created = receipt.logs.find((l) => l.address.toLowerCase() === GENIUS_FACTORY.toLowerCase() && l.topics[0] === events.getEventTopic("TokenLaunched"));
  if (!created) throw new Error("Confirmed, but no TokenLaunched event was found. Check the transaction.");
  return { coin: events.parseLog(created).args.token, tx: tx.hash, bought: ethers.utils.formatEther(bought), creator: address };
}
