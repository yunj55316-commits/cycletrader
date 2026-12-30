import { ethers } from "ethers";
import { evmSigner } from "./evm";
import type { CoinInfo, Ctx, LaunchResult } from "./types";

// sender.family v2 factory proxy (Ethereum). https://sender.family/docs — contracts are not audited.
export const SENDER_FACTORY = "0x90c7fa39a0121a50be9086d46dac36b7323b6cb8";
const SUPPLY = 1_000_000_000;
const MAX_FEE = ethers.utils.parseEther("0.01");
export const DEFAULT_TICK = 195800;

const EVENT =
  "event LaunchedV2(bytes32 indexed pool,address indexed token,address indexed launcher,address beneficiary,address base,uint256 positionId,int24 launchTick,int24 poolTick,int24 tickLower,int24 tickUpper,bool token0,uint16 creatorBps,uint16 treasuryBps,uint16 holderBps,uint256 launchBlock,uint256 guardDuration)";
const ABI = [
  "function launchFee() view returns (uint256)",
  "function launchV2(tuple(string name,string symbol,string metadataURI,address base,int24 launchTick,address beneficiary,bool holderRewards,uint128 initialBuy,uint128 minimumOutput,uint256 deadline,address[] earlyBuyers) p) payable returns (address token,uint256 positionId)",
  EVENT,
];

/** Tick for an opening market cap in ETH, on the 200 grid. */
export const tickForMcap = (mcap: number) => Math.round(Math.log(SUPPLY / mcap) / Math.log(1.0001) / 200) * 200;
export const mcapForTick = (tick: number) => SUPPLY / Math.pow(1.0001, tick);

/** Coins from the opening buy: single-sided full-range position, 1% fee taken from the budget. */
export function openingOut(eth: number, tick: number) {
  const net = eth * 0.99;
  return (SUPPLY * net) / (mcapForTick(tick) + net);
}

export type EthInput = CoinInfo & { uri: string; devBuy: string; slippage: number; payout: string; openMcap: number; holderRewards: boolean };

export async function launchEth(f: EthInput, ctx: Ctx): Promise<LaunchResult> {
  ctx.step("wallet");
  const { signer, address, provider } = await evmSigner(1, "Ethereum mainnet", ctx);
  const factory = new ethers.Contract(SENDER_FACTORY, ABI, signer);
  const [fee, balance] = await Promise.all([factory.launchFee() as Promise<ethers.BigNumber>, signer.getBalance()]);
  if (fee.gt(MAX_FEE)) throw new Error(`The launch fee is unexpectedly high (${ethers.utils.formatEther(fee)} ETH). Not signing.`);
  const buy = ethers.utils.parseEther(f.devBuy || "0");
  const value = fee.add(buy);
  if (balance.lte(value)) throw new Error(`You need more than ${ethers.utils.formatEther(value)} ETH plus gas.`);
  ctx.log(`wallet ${address.slice(0, 10)}… · ${Number(ethers.utils.formatEther(balance)).toFixed(4)} ETH · fee ${ethers.utils.formatEther(fee)} ETH`);

  const tick = tickForMcap(f.openMcap);
  const expected = buy.gt(0) ? openingOut(Number(f.devBuy), tick) : 0;
  const minimum = buy.gt(0) ? ethers.utils.parseEther((expected * (1 - Math.max(f.slippage, 0.2) / 100)).toFixed(6)) : ethers.constants.Zero;
  const block = await provider.getBlock("latest");
  const params = {
    name: f.name, symbol: f.symbol, metadataURI: f.uri,
    base: ethers.constants.AddressZero,
    launchTick: tick,
    beneficiary: f.holderRewards ? ethers.constants.AddressZero : f.payout || address,
    holderRewards: f.holderRewards,
    initialBuy: buy,
    minimumOutput: minimum,
    deadline: block.timestamp + 900,
    earlyBuyers: [],
  };
  ctx.log(`opening tick ${tick} · market cap ≈ ${mcapForTick(tick).toFixed(3)} ETH`);

  ctx.step("simulate");
  await factory.callStatic.launchV2(params, { value });
  ctx.log(buy.gt(0) ? `simulation ok · opening buy ≈ ${Math.round(expected).toLocaleString("en-US")} ${f.symbol}` : "simulation ok");

  ctx.step("send");
  const gas: ethers.BigNumber = await factory.estimateGas.launchV2(params, { value });
  const tx = await factory.launchV2(params, { value, gasLimit: gas.mul(125).div(100) });
  ctx.step("confirm", tx.hash);
  const receipt = await provider.waitForTransaction(tx.hash, 1);
  if (receipt.status !== 1) throw new Error("The transaction reverted. No token was created.");
  const events = new ethers.utils.Interface([EVENT]);
  const created = receipt.logs.find((l) => l.address.toLowerCase() === SENDER_FACTORY.toLowerCase() && l.topics[0] === events.getEventTopic("LaunchedV2"));
  if (!created) throw new Error("Confirmed, but no launch event was found. Check the transaction.");
  return { coin: events.parseLog(created).args.token, tx: tx.hash, bought: expected.toFixed(0), creator: address };
}
