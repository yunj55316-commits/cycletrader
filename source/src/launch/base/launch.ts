import { ethers } from "ethers";
import { BASE_CHAIN_ID, BUY_HOOK, FACTORY_ABI, PAIR_TOKEN, TOKEN_ABI, BASE_FACTORY } from "./config";
import { CURVES } from "./curve";
import { evmSigner } from "../evm";
import type { Ctx, LaunchResult } from "../types";
import { fees } from "../wallet";

export type LaunchForm = {
  name: string;
  symbol: string;
  startTick: number;
  devBuy: string;
  slippage: number;
  payout: string;
  referrer: string;
};

const coder = ethers.utils.defaultAbiCoder;

export function encodePoolConfig(startTick: number) {
  return coder.encode(
    ["uint8", "address", "int24[]", "int24[]", "uint16[]", "uint256[]"],
    [
      4, // Uniswap V4 multicurve
      PAIR_TOKEN,
      CURVES.map((c) => startTick + c.from),
      CURVES.map((c) => startTick + c.to),
      CURVES.map((c) => c.positions),
      CURVES.map((c) => ethers.utils.parseEther(c.share)),
    ],
  );
}

export function encodeBuyHook(buyer: string, amount: ethers.BigNumber, minOut: ethers.BigNumber) {
  return coder.encode(
    ["tuple(address buyRecipient,bytes v3Route,tuple(address,address,uint24,int24,address)[] v4Route,address inputCurrency,uint256 inputAmount,uint256 minAmountOut)"],
    [{ buyRecipient: buyer, v3Route: "0x", v4Route: [], inputCurrency: PAIR_TOKEN, inputAmount: amount, minAmountOut: minOut }],
  );
}

export async function launchBase(f: LaunchForm, uri: string, ctx: Ctx): Promise<LaunchResult> {
  const { mode, step: onStep } = ctx;
  onStep("wallet");
  const { signer, address, provider } = await evmSigner(BASE_CHAIN_ID, "Base mainnet", ctx);
  ctx.log(`wallet ${address.slice(0, 10)}… on Base`);
  const amount = ethers.utils.parseEther(f.devBuy || "0");
  const token = new ethers.Contract(PAIR_TOKEN, TOKEN_ABI, signer);

  if (amount.gt(0)) {
    const balance: ethers.BigNumber = await token.balanceOf(address);
    if (balance.lt(amount)) throw new Error(`Not enough paired token for the dev buy. Wallet holds ${ethers.utils.formatEther(balance)}.`);
    const allowance: ethers.BigNumber = await token.allowance(address, BUY_HOOK);
    if (allowance.lt(amount)) {
      onStep("approve");
      // exact amount only, so nothing is left approved after the launch
      const tx = await token.approve(BUY_HOOK, amount, await fees(mode, provider));
      onStep("approve", tx.hash);
      await tx.wait(1);
    }
  }

  const factory = new ethers.Contract(BASE_FACTORY, FACTORY_ABI, signer);
  const poolConfig = encodePoolConfig(f.startTick);
  const salt = ethers.utils.hexlify(ethers.utils.randomBytes(32));
  const args = (minOut: ethers.BigNumber) => [
    f.payout || address,
    [address],
    uri,
    f.name,
    f.symbol,
    poolConfig,
    f.referrer || ethers.constants.AddressZero,
    amount.gt(0) ? BUY_HOOK : ethers.constants.AddressZero,
    amount.gt(0) ? encodeBuyHook(address, amount, minOut) : "0x",
    salt,
  ];

  onStep("simulate");
  const sim = await factory.callStatic.deploy(...args(ethers.constants.Zero));
  let bought = ethers.constants.Zero;
  if (amount.gt(0)) bought = coder.decode(["uint256", "uint256"], sim.postDeployHookDataOut)[1];
  const minOut = bought.mul(10000 - Math.round(f.slippage * 100)).div(10000);

  onStep("send");
  const gas: ethers.BigNumber = await factory.estimateGas.deploy(...args(minOut));
  const tx = await factory.deploy(...args(minOut), { gasLimit: gas.mul(125).div(100), ...(await fees(mode, provider)) });
  onStep("confirm", tx.hash);
  const receipt = await tx.wait(1);

  let coin = sim.coin as string;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== BASE_FACTORY.toLowerCase()) continue;
    try {
      const parsed = factory.interface.parseLog(log);
      if (parsed.name === "CoinCreatedV4") coin = parsed.args.coin;
    } catch {
      /* other factory events */
    }
  }
  return { coin, tx: tx.hash, bought: ethers.utils.formatEther(bought), creator: address };
}
