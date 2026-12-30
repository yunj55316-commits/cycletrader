import {
  ActivationType, BaseFeeMode, buildCurveWithCustomSqrtPrices, CollectFeeMode, createSqrtPrices, DynamicBondingCurveClient,
  getQuoteFromInputAmount, MigrationFeeOption, MigrationOption, TokenAuthorityOption, TokenDecimal, TokenType,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction } from "@solana/web3.js";
import BN from "bn.js";
import bs58 from "bs58";
import { CURVES, TOTAL_SUPPLY } from "./base/curve";
import type { CoinInfo, Ctx, LaunchResult } from "./types";

// Meteora Dynamic Bonding Curve, quoted in SOL, copying the shape of the Base curve.
const WSOL = new PublicKey("So11111111111111111111111111111111111111112");
const SEGMENTS = 16;
/** The Base curve runs over 21000 ticks; DBC migrates at that same price multiple. */
export const MIGRATION_MULTIPLE = Math.pow(1.0001, CURVES[CURVES.length - 1].to);

/** Base-curve liquidity in each of 16 equal price steps. */
export function baseWeights() {
  const end = CURVES[CURVES.length - 1].to;
  const sqrtAt = (t: number) => Math.pow(1.0001, t / 2);
  const positions = CURVES.flatMap((c) =>
    Array.from({ length: c.positions }, (_, i) => {
      const lo = c.from + Math.floor((i * (c.to - c.from)) / c.positions);
      return { lo, hi: c.to, L: Number(c.share) / c.positions / (1 / sqrtAt(lo) - 1 / sqrtAt(c.to)) };
    }).filter((p) => p.lo < p.hi),
  );
  const weights = Array.from({ length: SEGMENTS }, (_, s) => {
    const a = (s * end) / SEGMENTS;
    const b = ((s + 1) * end) / SEGMENTS;
    return positions.reduce((sum, p) => sum + p.L * Math.max(0, (Math.min(b, p.hi) - Math.max(a, p.lo)) / (b - a)), 0);
  });
  const first = weights[0];
  return weights.map((w) => Number((w / first).toFixed(6)));
}

export function solCurve(startMcapSol: number) {
  const start = startMcapSol / TOTAL_SUPPLY;
  const prices = Array.from({ length: SEGMENTS + 1 }, (_, i) => start * Math.pow(MIGRATION_MULTIPLE, i / SEGMENTS));
  return buildCurveWithCustomSqrtPrices({
    token: {
      tokenType: TokenType.SPLToken, tokenBaseDecimal: TokenDecimal.SIX, tokenQuoteDecimal: TokenDecimal.NINE,
      tokenAuthorityOption: TokenAuthorityOption.Immutable, totalTokenSupply: TOTAL_SUPPLY, leftover: 1000,
    },
    fee: {
      baseFeeParams: { baseFeeMode: BaseFeeMode.FeeSchedulerLinear, feeSchedulerParam: { startingFeeBps: 100, endingFeeBps: 100, numberOfPeriod: 0, totalDuration: 0 } },
      dynamicFeeEnabled: false, collectFeeMode: CollectFeeMode.QuoteToken, creatorTradingFeePercentage: 0, poolCreationFee: 0, enableFirstSwapWithMinFee: false,
    },
    migration: { migrationOption: MigrationOption.MET_DAMM_V2, migrationFeeOption: MigrationFeeOption.FixedBps100, migrationFee: { feePercentage: 0, creatorFeePercentage: 0 } },
    liquidityDistribution: { partnerPermanentLockedLiquidityPercentage: 100, partnerLiquidityPercentage: 0, creatorPermanentLockedLiquidityPercentage: 0, creatorLiquidityPercentage: 0 },
    lockedVesting: { totalLockedVestingAmount: 0, numberOfVestingPeriod: 0, cliffUnlockAmount: 0, totalVestingDuration: 0, cliffDurationFromMigrationTime: 0 },
    activationType: ActivationType.Timestamp,
    sqrtPrices: createSqrtPrices(prices, TokenDecimal.SIX, TokenDecimal.NINE),
    liquidityWeights: baseWeights(),
  });
}

export const lamports = (sol: string) => new BN(Math.round(Number(sol || 0) * LAMPORTS_PER_SOL).toString());

/** Coins (whole units) a first buy of `sol` receives on a fresh curve. */
export function solQuote(startMcapSol: number, sol: string): { coins: number; raw: BN } {
  const curve = solCurve(startMcapSol);
  const quote = getQuoteFromInputAmount({ config: curve, swapBaseForQuote: false, amountIn: lamports(sol) });
  return { coins: Number(quote.outputAmount.toString()) / 1e6, raw: quote.outputAmount };
}

type Phantom = {
  connect: () => Promise<unknown>;
  publicKey: PublicKey;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
};

async function solWallet(ctx: Ctx) {
  if (ctx.mode === "burner") {
    if (!ctx.key) throw new Error("Paste a Solana burner secret key first.");
    let pair: Keypair;
    try {
      pair = Keypair.fromSecretKey(ctx.key.startsWith("[") ? Uint8Array.from(JSON.parse(ctx.key) as number[]) : bs58.decode(ctx.key));
    } catch {
      throw new Error("That is not a Solana secret key (base58 or a JSON byte array).");
    }
    return { publicKey: pair.publicKey, sign: async (tx: Transaction) => (tx.partialSign(pair), tx) };
  }
  const w = window as unknown as { phantom?: { solana?: Phantom }; solana?: Phantom };
  const injected = w.phantom?.solana ?? w.solana;
  if (!injected) throw new Error("No Solana wallet found. Install Phantom or similar, or use a burner key.");
  await injected.connect();
  return { publicKey: injected.publicKey, sign: (tx: Transaction) => injected.signTransaction(tx) };
}

/** Polls over HTTP: public RPCs often drop the WebSocket that confirmTransaction relies on. */
async function confirm(connection: Connection, signature: string, lastValid: number, label: string) {
  for (;;) {
    const { value } = await connection.getSignatureStatuses([signature]);
    const status = value[0];
    if (status?.err) throw new Error(`${label} failed on-chain.`);
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return;
    if (!status && (await connection.getBlockHeight("confirmed")) > lastValid) throw new Error(`${label} expired without being included. Check the explorer before retrying.`);
    await new Promise((done) => setTimeout(done, 1500));
  }
}

export type SolInput = CoinInfo & { uri: string; devBuy: string; slippage: number; payout: string; startMcap: number };

export async function launchSol(f: SolInput, ctx: Ctx): Promise<LaunchResult> {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  if (bytes(f.name) > 32 || bytes(f.symbol) > 10) throw new Error("Solana allows 32 bytes for the name and 10 for the ticker.");

  ctx.step("wallet");
  const wallet = await solWallet(ctx);
  const connection = new Connection(ctx.rpc, "confirmed");
  const client = new DynamicBondingCurveClient(connection, "confirmed");
  const owner = wallet.publicKey;
  const balance = await connection.getBalance(owner);
  const need = Number(f.devBuy || 0) + 0.05;
  if (balance / LAMPORTS_PER_SOL < need) throw new Error(`Keep at least ${need.toFixed(3)} SOL for the buy, rent and fees. Wallet holds ${(balance / LAMPORTS_PER_SOL).toFixed(4)}.`);
  ctx.log(`wallet ${owner.toBase58().slice(0, 8)}… · ${(balance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);

  const receiver = f.payout ? new PublicKey(f.payout) : owner;
  const buy = lamports(f.devBuy);
  const quoted = buy.gtn(0) ? solQuote(f.startMcap, f.devBuy) : null;
  const mint = Keypair.generate();
  const firstBuyParam = quoted
    ? { buyer: owner, buyAmount: buy, minimumAmountOut: quoted.raw.muln(10000 - Math.round(f.slippage * 100)).divn(10000), referralTokenAccount: null }
    : undefined;
  const pool = { name: f.name, symbol: f.symbol, uri: f.uri, payer: owner, poolCreator: owner, baseMint: mint.publicKey };

  const send = async (tx: Transaction, extra: Keypair[], label: string, main: boolean) => {
    const latest = await connection.getLatestBlockhash("confirmed");
    tx.feePayer = owner;
    tx.recentBlockhash = latest.blockhash;
    if (extra.length) tx.partialSign(...extra);
    if (main) ctx.step("simulate");
    const sim = await connection.simulateTransaction(tx);
    if (sim.value.err) throw new Error(`${label} simulation failed: ${sim.value.logs?.slice(-3).join(" · ") ?? JSON.stringify(sim.value.err)}`);
    ctx.log(`${label}: simulation ok`);
    const signed = await wallet.sign(tx);
    if (main) ctx.step("send");
    const hash = await connection.sendRawTransaction(signed.serialize());
    if (main) ctx.step("confirm", hash);
    else ctx.log(`${label} sent ${hash.slice(0, 16)}…`);
    await confirm(connection, hash, latest.lastValidBlockHeight, label);
    return hash;
  };

  // a config left over from a failed pool step is reused, so its rent is not paid twice
  const cacheKey = `cj_dbc:${owner.toBase58()}:${receiver.toBase58()}:${f.startMcap}`;
  const store = typeof localStorage === "undefined" ? null : localStorage;
  const saved = store?.getItem(cacheKey);
  let config = saved ? new PublicKey(saved) : null;
  if (config && !(await connection.getAccountInfo(config))) config = null;

  let hash: string;
  if (config) {
    ctx.log(`reusing curve config ${config.toBase58().slice(0, 8)}…`);
    const tx = firstBuyParam
      ? await client.creator.createPoolWithFirstBuy({ createPoolParam: { ...pool, config }, firstBuyParam })
      : await client.creator.createPool({ ...pool, config });
    hash = await send(tx, [mint], "pool", true);
  } else {
    const configKey = Keypair.generate();
    const txs = await client.partner.createConfigAndPoolWithFirstBuy({
      ...solCurve(f.startMcap),
      config: configKey.publicKey, feeClaimer: receiver, leftoverReceiver: receiver, quoteMint: WSOL, payer: owner,
      preCreatePoolParam: { name: f.name, symbol: f.symbol, uri: f.uri, poolCreator: owner, baseMint: mint.publicKey },
      firstBuyParam,
    });
    ctx.step("approve");
    await send(txs.createConfigTx, [configKey], "curve config", false);
    store?.setItem(cacheKey, configKey.publicKey.toBase58());
    hash = await send(txs.createPoolWithFirstBuyTx, [mint], "pool", true);
  }
  return { coin: mint.publicKey.toBase58(), tx: hash, bought: quoted ? quoted.coins.toFixed(0) : "0", creator: owner.toBase58() };
}
