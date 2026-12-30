// Zora coin contracts on Base mainnet. Checked on-chain (see README).
export const ZORA_FACTORY = "0x777777751622c0d3258f214F9DF38E35BF45baF3";
/** BuySupplyWithV4SwapHook: makes the first buy inside the launch transaction. */
export const BUY_HOOK = "0xd8CC7bCA1dE52eA788829B16E375e9B96C18D433";
/** Every coin launched here is backed by this token, and the dev buy is paid in it. */
export const PAIR_TOKEN = "0xbb8d01509c98f4719c0934C18009FA5Bc26DBBB4";
export const PAIR_FALLBACK_SYMBOL = "darkwebhacker";
export const ZORA_TOKEN = "0x1111111111166b7FE7bd91427724B487980aFc69";
export const CYCLE_ROUTER = "0x1b81D678ffb9C0263b24A97847620C99d213eB14";
export const DEFAULT_START_PRICE = "0.00000002";
export const DEFAULT_RPC = "https://mainnet.base.org";
export const BASE_CHAIN_ID = 8453;

export const FACTORY_ABI = [
  "function deploy(address payoutRecipient,address[] owners,string uri,string name,string symbol,bytes poolConfig,address platformReferrer,address postDeployHook,bytes postDeployHookData,bytes32 coinSalt) payable returns (address coin, bytes postDeployHookDataOut)",
  "event CoinCreatedV4(address indexed caller,address indexed payoutRecipient,address indexed platformReferrer,address currency,string uri,string name,string symbol,address coin,tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks) poolKey,bytes32 poolKeyHash,string version)",
];

export const TOKEN_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
];
