# CycleTrader

`index.html` is the built, self-contained app. Open it or host it as a static page.

The source is in `source/`. To rebuild:

    cd source && npm install && npm run build && cp dist/index.html ../index.html

- `src/engine/cycle.js`: trading engine, ported from the original `app.js`
- `src/scene/SceneEngine.ts`: three.js scene, camera director and effects
- `src/ui/`: cutscenes, HUD boxes, Director menu

Use burner keys only. Token approvals are unlimited until revoked. Trading with yourself to create volume (wash trading) is illegal in many places.

## Terminal and 3D features

- **Simulate**: plays the full cycle flow with no wallet and no transactions
- **Launch review**: popup with estimated cost before any real run
- Phase tracker, log filters, copy/export, history CSV export
- `src/scene/Extras.ts`: hex platform, cycle chain, data cubes, trade streams
- Start stays locked if the quote token is not the pool's token0 (swap direction would be wrong)
