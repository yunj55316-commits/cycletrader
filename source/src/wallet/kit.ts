// Junkie Wallet Kit: our own connect screen. Browser wallets are found directly (EIP-6963 for
// EVM, injected providers for Solana); phone wallets go through WalletConnect with our QR code.

export type Eip1193 = {
  request: (a: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, fn: (...a: never[]) => void) => void;
  disconnect?: () => Promise<unknown>;
};
export type SolWallet = {
  connect: () => Promise<unknown>;
  disconnect?: () => Promise<unknown>;
  publicKey: { toBase58: () => string } | null;
  signTransaction: unknown;
};
export type Family = "evm" | "sol";
export type Choice = { id: string; name: string; icon?: string };

type State = {
  open: Family | null;
  evm: { name: string; address: string } | null;
  sol: { name: string; address: string } | null;
  uri: string;
  busy: string;
  error: string;
};

/** Public id from dashboard.reown.com. Set it in index.html or with VITE_REOWN_PROJECT_ID. */
export const projectId = () =>
  document.querySelector<HTMLMetaElement>('meta[name="reown-project-id"]')?.content.trim() ||
  String(import.meta.env.VITE_REOWN_PROJECT_ID ?? "");

let state: State = { open: null, evm: null, sol: null, uri: "", busy: "", error: "" };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const snapshot = () => state;

let evmProvider: Eip1193 | null = null;
let solProvider: SolWallet | null = null;
let waiting: { family: Family; resolve: () => void; reject: (e: Error) => void }[] = [];
let attempt = 0;

const announced = new Map<string, { name: string; icon: string; provider: Eip1193 }>();
addEventListener("eip6963:announceProvider", (event) => {
  const { info, provider } = (event as CustomEvent).detail;
  announced.set(info.rdns, { name: info.name, icon: info.icon, provider });
  set({});
});
const discover = () => dispatchEvent(new Event("eip6963:requestProvider"));
discover();

const win = () =>
  window as unknown as {
    ethereum?: Eip1193;
    phantom?: { solana?: SolWallet };
    solflare?: SolWallet;
    backpack?: SolWallet;
    solana?: SolWallet;
  };

function solWallets() {
  const w = win();
  const found = (
    [["phantom", "Phantom", w.phantom?.solana], ["solflare", "Solflare", w.solflare], ["backpack", "Backpack", w.backpack]] as const
  ).filter((x) => x[2]);
  return found.length || !w.solana ? found : ([["solana", "Solana wallet", w.solana]] as const);
}

export function choices(family: Family): Choice[] {
  if (family === "sol") return solWallets().map(([id, name]) => ({ id, name }));
  const list: Choice[] = [...announced].map(([id, w]) => ({ id, name: w.name, icon: w.icon }));
  if (!list.length && win().ethereum) list.push({ id: "injected", name: "Browser wallet" });
  return list;
}

export function openKit(family: Family) {
  discover();
  set({ open: family, uri: "", busy: "", error: "" });
}

export function closeKit() {
  attempt++;
  waiting.forEach((w) => w.reject(new Error("Wallet connection cancelled.")));
  waiting = [];
  set({ open: null, uri: "", busy: "", error: "" });
}

function connected(family: Family, name: string, address: string) {
  set({ [family]: { name, address }, open: null, uri: "", busy: "", error: "" });
  waiting.filter((w) => w.family === family).forEach((w) => w.resolve());
  waiting = waiting.filter((w) => w.family !== family);
}

const fail = (e: unknown) =>
  set({ busy: "", uri: "", error: String((e as { message?: string })?.message ?? e).slice(0, 180) });

export async function pick(family: Family, id: string) {
  const mine = ++attempt;
  const choice = choices(family).find((c) => c.id === id);
  if (!choice) return;
  set({ busy: `Approve the request in ${choice.name}…`, error: "", uri: "" });
  try {
    if (family === "sol") {
      const wallet = solWallets().find((w) => w[0] === id)![2]!;
      await wallet.connect();
      if (mine !== attempt) return;
      solProvider = wallet;
      connected("sol", choice.name, wallet.publicKey!.toBase58());
    } else {
      const provider = announced.get(id)?.provider ?? win().ethereum!;
      const [address] = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      if (mine !== attempt) return;
      useEvm(provider, choice.name, address);
    }
  } catch (e) {
    if (mine === attempt) fail(e);
  }
}

function useEvm(provider: Eip1193, name: string, address: string) {
  evmProvider = provider;
  provider.on?.("accountsChanged", ((accounts: string[]) => {
    if (evmProvider !== provider) return;
    if (accounts.length) set({ evm: { name, address: accounts[0] } });
    else {
      evmProvider = null;
      set({ evm: null });
    }
  }) as (...a: never[]) => void);
  connected("evm", name, address);
}

export async function pickWalletConnect() {
  const id = projectId();
  if (!id) return fail("Phone wallets are not switched on yet: the site needs its Reown project ID.");
  const mine = ++attempt;
  set({ busy: "Creating a secure link…", error: "", uri: "" });
  try {
    const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
    const provider = await EthereumProvider.init({
      projectId: id,
      optionalChains: [8453, 1, 56],
      showQrModal: false,
      rpcMap: { 1: "https://ethereum-rpc.publicnode.com", 56: "https://bsc-dataseed.binance.org", 8453: "https://mainnet.base.org" },
      metadata: { name: "Crypto Junkie", description: "Launch coins on Base, Ethereum and BNB Chain.", url: location.origin, icons: [] },
    });
    if (mine !== attempt) return;
    provider.on("display_uri", (uri: string) => {
      if (mine === attempt) set({ uri, busy: "Scan with your phone wallet" });
    });
    await provider.connect();
    if (mine !== attempt) return void provider.disconnect();
    useEvm(provider as unknown as Eip1193, "WalletConnect", provider.accounts[0]);
  } catch (e) {
    if (mine === attempt) fail(e);
  }
}

export async function disconnect(family: Family) {
  const provider = family === "evm" ? evmProvider : solProvider;
  if (family === "evm") evmProvider = null;
  else solProvider = null;
  set({ [family]: null });
  try {
    await provider?.disconnect?.();
  } catch {
    /* the wallet already dropped the session */
  }
}

async function ensure(family: Family) {
  if (family === "evm" ? evmProvider : solProvider) return;
  openKit(family);
  await new Promise<void>((resolve, reject) => waiting.push({ family, resolve, reject }));
}

export async function evmWallet() {
  await ensure("evm");
  return evmProvider!;
}

export async function solanaWallet() {
  await ensure("sol");
  return solProvider!;
}
