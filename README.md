# Crypto Junkie

<p align="center"><a href="https://yunj55316-commits.github.io/cycletrader/"><img src="og.png" alt="Crypto Junkie" width="520"></a></p>

`index.html` is the built, self-contained app. Open it or host it as a static page.

**Exact logo file:** upload your original as `logo.jpg` (or `.png`, `.webp`) next to `index.html`. The hosted site then uses it everywhere, with no rebuild. Without it, the built-in logo (`source/src/assets/brand.svg`) is shown.

The source is in `source/`. To rebuild:

    cd source && npm install && npm run build && cp dist/index.html ../index.html

- `src/engine/cycle.js`: trading engine, ported from the original `app.js`
- `src/launch/`: one adapter per network (`base/`, `sol.ts`, `bnb.ts`, `eth.ts`), Pinata, market data
- `src/ui/CreatePage.tsx`, `src/ui/ForgeCutscene.tsx`, `src/scene/ForgeScene.ts`, `src/portal.css`: Launchpad and its cutscene
- `src/scene/JunkieScene.ts`: 3D backdrop (coin shield, crown, mascot, slime, coins, candles)
- `src/ui/JunkieHud.tsx`: console mascot, slime tank and one block per cycle
- `src/ui/commands.ts`: typed console commands
- `src/ui/Intro.tsx`, `src/scene/IntroScene.ts`: 3D intro shown once per browser session (**Watch intro** replays it)
- `src/ui/Home.tsx`, `src/ui/content.ts`, `src/junkie.css`: home page, intro copy and compact layout
- `src/ui/ChainLogo.tsx`: SOL, BNB, ETH and Base emblems
- `src/ui/TelegramPromo.tsx`, `src/scene/TelegramScene.ts`, `src/telegram.css`: 3D Telegram bot section on the home page. The bot link is in `src/ui/telegram.ts`
- `src/upgrade.css`: compact menu, home and Console styling (loaded last)
- `src/assets/`: artwork. `brand.webp` is the copy of `brand.svg` the app loads (re-export it if you change the SVG). `brand.svg` (full logo) and `mark.svg` (emblem) are the Crypto Junkie logo (Dr.Mox crown, teal shield, painted face). `og.png` is the link-preview image; the icons and loading-screen logo are embedded in `source/index.html`
- `src/wallet/`: Junkie Wallet Kit (`kit.ts` logic, `ConnectKit.tsx` screen, `kit.css` colours)

Use burner keys only. Token approvals are unlimited until revoked. Trading with yourself to create volume (wash trading) is illegal in many places.

## Wallet kit

The Launchpad uses our own connect screen. Browser wallets (EVM and Solana) work with no setup. Phone wallets on Base, Ethereum and BNB connect by WalletConnect QR code and need a Reown project ID:

1. Create a project (AppKit type) at https://dashboard.reown.com and copy the Project ID.
2. Paste it into `<meta name="reown-project-id" content="">` near the top of `index.html` (both the root file and `source/index.html`).
3. Add your site's domain to the project's allow list in the dashboard.

A connected wallet approves every transaction. It connects when a launch needs it, and can be disconnected on the Wallet step. The console does not use the kit.

## Launchpad (create a coin)

Open **Launchpad**, pick a network, then go through Coin → Market → Wallet → Launch. You need a [Pinata JWT](https://app.pinata.cloud/developers/api-keys) and a wallet (burner key or browser wallet). Every launch is simulated before it is sent. Keys and the JWT are never saved.

| Network | Venue | Contracts | Terms |
| --- | --- | --- | --- |
| Base | Junkie Multicurve | factory `0x777777751622c0d3258f214F9DF38E35BF45baF3`, buy hook `0xd8CC7bCA1dE52eA788829B16E375e9B96C18D433` | paired with `0xbb8d…bbb4` |
| Solana | Junkie SOL Curve (Meteora DBC) | DBC program via `@meteora-ag/dynamic-bonding-curve-sdk` 2.0.1 | SOL quote, Base curve shape in 16 segments, 1% fee, DAMM v2 at about 8.2× |
| BNB Chain | Junkie BNB Foundation ([Genius.fun](https://genius.fun/docs/integrate)) | factory `0x37eE8AeE29C5efd3C1A7edA6dF3F510779928a37`, router `0xd8b71b46498A36A4607EAb5C735BeE1DAb7F263d` | fixed by Genius |
| Ethereum | Junkie ETH Market ([sender.family](https://sender.family/docs) v2) | factory `0x90c7fa39a0121a50be9086d46dac36b7323b6cb8` | opening cap is yours; **unaudited contracts** |

How far each was tested (no real mainnet launch has been made):

- **Base:** previously tested on a local fork; this change only moves the code.
- **Solana:** the full launch ran in a local VM with the mainnet Meteora programs and received the quoted amount. The config step also simulates on mainnet.
- **BNB Chain and Ethereum:** the launch calls simulate on mainnet (read-only). Signing and receipt parsing are untested.

Notes: Genius currently rejects Foundation launches with buyback off, so it is on. sender.family may not display images hosted outside its own storage. Browser launches are listed under **My coins**.

## Console

A cycle run shows only in the console, with no cutscene (the cutscene is for coin launches). Type `help` for commands. `sim` plays the flow with no wallet and no transactions. `start` opens the same cost review as the button. **Full console** fills the screen, `Esc` shrinks it.

Start stays locked if the quote token is not the pool's token0 (swap direction would be wrong).
