# Engine benchmark

- **Date:** 2026-12-13
- **Engine:** Stockfish.js 19.0.2, lite single-threaded build (`public/stockfish/`)
- **Settings:** MultiPV 2, default hash (16 MB), one thread
- **Game:** Kasparov–Topalov, Wijk aan Zee 1999 (`tests/fixtures/pgn/kasparov-topalov-1999.pgn`). It has 87 plies, so 88 positions. It is an unusually sharp tactical game, so it is close to a worst case.
- **Machine:** laptop with an Intel Core i5-1135G7 (4 cores, 2.4 GHz), Node 25.8 (V8)
- **Command:** `npm run bench:engine`

The benchmark runs the same WebAssembly file the browser loads, on V8 (Chrome's JavaScript engine). It should be close to desktop Chrome on the same machine.

## Results

### Without a time cap

Depth limit only, which is the starting point from AGENTS.md.

| Depth | Whole game      | Mean per position | Slowest position |
| ----- | --------------- | ----------------- | ---------------- |
| 12    | 7.8 s           | 88 ms             | 0.35 s           |
| 16    | 60.3 s          | 685 ms            | 6.4 s            |
| 20    | 478.6 s (8 min) | 5.4 s             | 69.4 s           |

The cost per depth step grows steeply, and one or two sharp positions dominate the deeper runs. At depth 20, a single position took 69 s.

### With a time cap (shipped presets)

The search ends at the target depth or the time cap, whichever comes first (`go depth N movetime T`).

| Preset   | Depth | Cap per position | Whole game        | Mean per position | Slowest position | Positions below target depth |
| -------- | ----- | ---------------- | ----------------- | ----------------- | ---------------- | ---------------------------- |
| Quick    | 12    | 1 s              | 7.8 s             | 89 ms             | 0.40 s           | 0 of 87                      |
| Standard | 16    | 3 s              | 66.8 s\*          | 760 ms            | 3.0 s            | 1 of 87                      |
| Deep     | 20    | 10 s             | 292.1 s (4.9 min) | 3.3 s             | 10.0 s           | 2 of 87                      |

\* This run shared the CPU with other work (a browser check and the type checker). Without that contention, Standard should come in a little under the uncapped depth-16 figure of 60 s.

The cap bounds the worst case, and it affected only a few positions. Each evaluation records the depth it actually reached, so later stages can treat shallow results with caution. Brilliant-move detection, for example, requires sufficient depth.

## Browser check

Headless Chrome 159, through the app's Web Worker transport:

- The engine started (`uci`, then `isready`) in **218 ms**.
- A 7-ply game was analyzed with the Quick preset in **0.5 s**.
- Cross-origin isolation was **not** required.

### Full review in the app (Phase 7)

Measured on 2026-12-13 on the same laptop, through the real UI against the production build (`vite preview`): from pressing Analyze to the finished review, for the Kasparov–Topalov game (88 positions) with the Quick preset.

| Browser (headless, Playwright) | Quick, whole game |
| ------------------------------ | ----------------- |
| Chromium                       | 7.4 s             |
| Firefox                        | 6.5 s             |

Both match the Node figure of 7.8 s, so the Web Worker adds no measurable overhead. In earlier Phase 6 checks, Standard took 59–66 s for this game in headless Chrome.

**DevTools CPU throttling is not a phone substitute.** With Chrome's 4× CPU throttling, the same review took 8.5 s. The throttle slows the page's main thread, but not the engine's Web Worker, so it cannot estimate phone performance.

## Not yet measured

- **Mobile devices.** These must be measured on real hardware; emulation does not slow the engine (see above). Expect roughly 2–4 times slower than this laptop.
- **Safari.** WebKit runs the end-to-end tests in CI, but its speed has not been measured.
- **Typical games.** Games between club players are usually less sharp than this fixture.

## Takeaways

- **Quick** (about 8 s per game) suits mobile and fast feedback.
- **Standard** (about 1 minute for a sharp 87-ply game on a laptop) is a reasonable desktop default. On a phone it may take 2–4 minutes.
- **Deep** takes several minutes even on a laptop. Offer it as an explicit opt-in.
- **Phase 6** should show progress for every position and a cancel button. Both are already supported by the analyzer.
