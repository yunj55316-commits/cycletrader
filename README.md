# Crypto Junkie

`index.html` is the built, self-contained app. Open it or host it as a static page.

The source is in `source/`. To rebuild:

    cd source && npm install && npm run build && cp dist/index.html ../index.html

- `src/engine/cycle.js`: trading engine, ported from the original `app.js`
- `src/zora/`: coin launch (factory, hook, curve, Pinata), market data
- `src/ui/CreatePage.tsx`, `src/ui/ForgeCutscene.tsx`, `src/scene/ForgeScene.ts`, `src/portal.css`: Zora Portal and its cutscene
- `src/scene/JunkieScene.ts`: 3D backdrop (coin shield, crown, mascot, slime, coins, candles)
- `src/ui/JunkieHud.tsx`: console mascot, slime tank and one block per cycle
- `src/ui/commands.ts`: typed console commands
- `src/assets/`: artwork. Add `logo.png` (or `.jpg`/`.webp`) here to use your own logo instead of the drawn one, then rebuild

Use burner keys only. Token approvals are unlimited until revoked. Trading with yourself to create volume (wash trading) is illegal in many places.

## Zora Portal (create a coin)

Open **Zora Portal**, upload a logo, paste a [Pinata JWT](https://app.pinata.cloud/developers/api-keys), fill in a name and ticker, open **Wallet & RPC** for your burner key (or pick Browser wallet), then **Review & launch coin**.

- Pair and dev buy: always `0xbb8d01509c98f4719c0934c18009fa5bc26dbbb4` (darkwebhacker)
- Start price: `0.00000002` darkwebhacker per coin by default (about 20 darkwebhacker fully diluted). The **total mcap** switch takes a market cap instead
- Zora factory `0x777777751622c0d3258f214F9DF38E35BF45baF3`, dev-buy hook `0xd8CC7bCA1dE52eA788829B16E375e9B96C18D433` (Base)
- The approval is for the exact dev-buy amount. The launch is simulated before it is sent
- The JWT and private key are never saved
- A 3D cutscene follows the real launch: cut, scan, build, match. **Preview 3D build** plays it without sending anything
- Tested on a local fork of Base with Pinata stubbed, not with a mainnet launch. Try a small dev buy first

**Launches** lists coins made in this browser. A shared board needs a server with `/api/launches`, which this static page does not have.

## Console

A cycle run shows only in the console, with no cutscene (the cutscene is for coin launches). Type `help` for commands. `sim` plays the flow with no wallet and no transactions. `start` opens the same cost review as the button. **Full console** fills the screen, `Esc` shrinks it.

Start stays locked if the quote token is not the pool's token0 (swap direction would be wrong).
