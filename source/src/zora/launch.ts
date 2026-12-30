import { ethers } from "ethers";
import { BUY_HOOK, FACTORY_ABI, PAIR_TOKEN, TOKEN_ABI, ZORA_FACTORY } from "./config";
import { CURVES } from "./curve";
import { pinFile, pinJson } from "./pinata";
import { fees, getSigner, type WalletMode } from "./wallet";

export type LaunchForm = {
  name: string;
  symbol: string;
  description: string;
  image: File;
  media: File | null;
  website: string;
  twitter: string;
  category: string;
  startTick: number;
  devBuy: string;
  slippage: number;
  payout: string;
  referrer: string;
};

export type LaunchStep = "pin" | "wallet" | "approve" | "simulate" | "send" | "confirm" | "done";

export type LaunchResult = { coin: string; tx: string; uri: string; bought: string; creator: string };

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

/** Image, optional media and metadata JSON. Returns the metadata URI. */
export async function pinMetadata(jwt: string, f: LaunchForm): Promise<string> {
  const image = `ipfs://${await pinFile(jwt, f.image)}`;
  const media = f.media ? `ipfs://${await pinFile(jwt, f.media)}` : "";
  const mime = f.media ? f.media.type || "application/octet-stream" : f.image.type;
  const properties: Record<string, string> = {};
  if (f.category) properties.category = f.category;
  if (f.website) properties.website = f.website;
  if (f.twitter) properties.twitter = f.twitter;
  const metadata = {
    name: f.name,
    symbol: f.symbol,
    description: f.description,
    image,
    ...(media ? { animation_url: media } : {}),
    content: { uri: media || image, mime },
    ...(f.website ? { external_url: f.website } : {}),
    properties,
  };
  return `ipfs://${await pinJson(jwt, `${f.symbol}-metadata`, metadata)}`;
}

export async function launchCoin(
  f: LaunchForm,
  uri: string,
  mode: WalletMode,
  onStep: (step: LaunchStep, detail?: string) => void,
): Promise<LaunchResult> {
  onStep("wallet");
  const { signer, address } = await getSigner(mode);
  const provider = signer.provider!;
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

  const factory = new ethers.Contract(ZORA_FACTORY, FACTORY_ABI, signer);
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
    if (log.address.toLowerCase() !== ZORA_FACTORY.toLowerCase()) continue;
    try {
      const parsed = factory.interface.parseLog(log);
      if (parsed.name === "CoinCreatedV4") coin = parsed.args.coin;
    } catch {
      /* other factory events */
    }
  }
  onStep("done", tx.hash);
  return { coin, tx: tx.hash, uri, bought: ethers.utils.formatEther(bought), creator: address };
}
