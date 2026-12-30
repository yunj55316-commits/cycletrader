# CycleTrader

## Coin Forge (create a coin on Zora)

Open **Create coin**, upload a logo, paste a [Pinata JWT](https://app.pinata.cloud/developers/api-keys), fill in the name and ticker, and launch.

- Pairing and dev buy: always `0xbb8d01509c98f4719c0934c18009fa5bc26dbbb4` (darkwebhacker)
- Start price: `0.00000002` darkwebhacker per coin by default (20 darkwebhacker fully diluted). The **total mcap** switch takes a market cap instead
- Factory `0x777777751622c0d3258f214F9DF38E35BF45baF3`, dev-buy hook `0xd8CC7bCA1dE52eA788829B16E375e9B96C18D433` (Base)
- The approval is for the exact dev-buy amount. The launch is simulated before it is sent, and slippage is enforced on the dev buy
- The JWT and private key are never saved
- Tested end to end on a local fork of Base, not with a real mainnet launch. Try a small dev buy first

Also new: live market ticker, paired-token panel, Launch Board, approval revoke, coin inspector, converter, Ctrl+K menu, and a richer 3D scene with a launch rocket.

The Launch Board's shared "Everyone" tab needs a server with `/api/launches`; this static build lists only your own browser's launches.

`index.html` is the built, self-contained app. Open it or host it as a static page.

The source is in `source/`. To rebuild:

    cd source && npm install && npm run build && cp dist/index.html ../index.html

- `src/engine/cycle.js`: trading engine, ported from the original `app.js`
- `src/scene/SceneEngine.ts`: three.js scene, camera director and effects
- `src/scene/Cyber.ts`, `src/cyber.css`: default neon cyberpunk theme (sky, sun, themed coins). Other themes are in the Director menu
- `src/scene/World.ts`: mirror floor, skyline extras, billboards, rain, rocket
- `src/zora/`: coin launch (factory, hook, curve, Pinata), market data
- `src/ui/`: cutscenes, HUD boxes, Director menu, Coin Forge, board and tools

Use burner keys only. Token approvals are unlimited until revoked. Trading with yourself to create volume (wash trading) is illegal in many places.

## Terminal and 3D features

- **Simulate**: plays the full cycle flow with no wallet and no transactions
- **Launch review**: popup with estimated cost before any real run
- Phase tracker, log filters, copy/export, history CSV export
- `src/scene/Extras.ts`: hex platform, cycle chain, data cubes, trade streams
- Start stays locked if the quote token is not the pool's token0 (swap direction would be wrong)

## Run cutscene and setup popup

- **Wallet & Pool** popup holds the RPC, private key, tokens and pool address. Loading the pool closes it
- The cutscene stays on screen from the first order until the last cycle ends. `Esc` minimises it to a dock, and **Stop** finishes the current cycle first
- Inputs are locked during a run, and editing the wallet or market keeps Start locked until the pool is loaded again
