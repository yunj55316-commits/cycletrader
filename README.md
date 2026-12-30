# Crypto Junkie

`index.html` is the built, self-contained app. Open it or host it as a static page.

The source is in `source/`. To rebuild:

    cd source && npm install && npm run build && cp dist/index.html ../index.html

- `src/engine/cycle.js`: trading engine, ported from the original `app.js`
- `src/scene/JunkieScene.ts`: 3D backdrop (coin shield, crown, mascot, slime, coins, candles)
- `src/ui/JunkieHud.tsx`: console mascot, slime tank and one block per cycle
- `src/ui/commands.ts`: typed console commands
- `src/assets/`: artwork. Add `logo.png` (or `.jpg`/`.webp`) here to use your own logo instead of the drawn one, then rebuild

Use burner keys only. Token approvals are unlimited until revoked. Trading with yourself to create volume (wash trading) is illegal in many places.

## Console

A run shows only in the console; there are no cutscenes or overlays. Type `help` for commands. `sim` plays the flow with no wallet and no transactions. `start` opens the same cost review as the button. **Full console** fills the screen, `Esc` shrinks it.

Start stays locked if the quote token is not the pool's token0 (swap direction would be wrong).
