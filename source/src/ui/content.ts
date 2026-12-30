// Shared by the home page and the intro. Every claim here is something the app actually does.

export const HOW: [title: string, text: string][] = [
  ["Coin", "Drop a logo, name it, pick a ticker. It gets pinned to IPFS through your own Pinata key."],
  ["Market", "Set the opening value and your first buy. The network's fixed rules are shown up front."],
  ["Wallet", "Use your browser wallet or a burner key. Nothing you paste is saved."],
  ["Launch", "The launch is simulated, then signed and sent. You watch every step in 3D."],
];

export const WHY: [icon: string, title: string, text: string][] = [
  ["⛓", "Four chains, one form", "SOL, BNB, ETH and Base without switching sites or retyping your coin."],
  ["🛡", "Simulate before send", "A launch that would revert is caught before you broadcast it."],
  ["🔑", "Keys never saved", "Signing happens in your browser. No account, no custody."],
  ["⚡", "Buy in the launch", "Your first buy goes in the same transaction that opens the market."],
  ["▶", "Free dry run", "Preview the whole launch cutscene. Nothing signed, sent or uploaded."],
  ["👁", "Rules up front", "Supply, fees and graduation terms are on screen before you sign."],
];

export const openIntro = () => window.dispatchEvent(new CustomEvent("cj-intro"));
