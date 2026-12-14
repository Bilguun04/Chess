# Phase 1 — Technical Feasibility Report

- **Date:** 2026-12-13
- **Status:** Approved, with the decisions recorded in [Section 7](#7-decisions)

This report covers what was investigated before writing any application code, what was found, and the decisions that follow from it. Facts come from official documentation or from live requests made on 2026-12-13. Anything that has not been verified is marked as such.

---

## 1. Chess.com game import

### 1.1 Findings

The Chess.com Published-Data API (PubAPI) is a read-only JSON API of public data. Its game endpoints are documented **per player**, not per game:

| Purpose                     | Endpoint (base `https://api.chess.com/pub/`)                 |
| --------------------------- | ------------------------------------------------------------ |
| List of monthly archives    | `player/{username}/games/archives`                           |
| One month of finished games | `player/{username}/games/{YYYY}/{MM}`                        |
| One month as PGN            | `player/{username}/games/{YYYY}/{MM}/pgn`                    |
| Daily games in progress     | `player/{username}/games`, `player/{username}/games/to-move` |

**No documented endpoint returns a single game by its ID.**

Live checks against the completed game `https://www.chess.com/game/live/189560631320`:

| Request                                              | Documented?          | Result                                                                                                                                                          |
| ---------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET api.chess.com/pub/game/189560631320`            | No (a guessed route) | `404` "Data provider not found" — the route does not exist                                                                                                      |
| `GET www.chess.com/callback/live/game/189560631320`  | **No**               | `200`. Returns `isFinished`, `pgnHeaders` (White, Black, Date, Result, Elo, TimeControl, Termination) and an encoded move list                                  |
| `GET api.chess.com/pub/player/dzej977/games/2026/12` | Yes                  | `200`, 378 games, 1.27 MB. The game is present, with `url`, `pgn`, `rules`, `time_class`, `end_time`, `rated`, and `white`/`black` `{username, rating, result}` |

Other documented behaviour:

- **Rate limits.** "Serial access rate is unlimited." Parallel requests may receive `429`. "Abnormal or suspicious activity" may get the app blocked.
- **Caching.** Responses carry `ETag` and `Last-Modified`. The docs say archives refresh "at most once every 12 hours" and, elsewhere, "24 hours", which contradict each other. The live response had `Cache-Control: max-age=5`, and a game finished the same day was already listed.
- **Month assignment.** A game is filed under the month it **ended**.
- **CORS.** The response included `Access-Control-Allow-Origin: *`.
- **Status codes.** The docs list `200`, `301`, `304`, `404`, `410` ("should not request this URL again") and `429`.
- **User-Agent.** Optional. The docs recommend including contact details so Chess.com can reach you before blocking.
- **Brand.** The docs ask that Chess.com's "board palettes, piece designs, sound effects, move classification glyphs" be respected.
- **Parsing cost.** The 1.27 MB monthly archive parsed in about 1.6 ms in V8.

### 1.2 Retrieval strategy (decided)

The product requirement is **game URL only**, with no extra input from the user. Documented endpoints alone cannot meet it, so the import is a hybrid:

1. **Validate the URL strictly.** Accept only `https` URLs on `chess.com` or `www.chess.com` with one of these paths: `/game/{live|daily}/{id}`, `/analysis/game/{live|daily}/{id}`, or the legacy `/{live|daily}/game/{id}`. A pasted URL without a scheme is allowed and treated as `https`. `/game/{id}` is rejected, because live and daily games use **separate ID spaces** (verified: the same number is a different game under each path). Never fetch the user's URL itself.
2. **Resolve metadata through the undocumented `callback` endpoint.** Use it only to read the two usernames, the end date, and `isFinished`. The request is built from a fixed trusted origin and the validated numeric ID.
3. **Fetch the PGN from the documented monthly archive.** Use `player/{white}/games/{YYYY}/{MM}`, where the month is the UTC month of the callback's `endTime`. Match on the canonical game `url`. If the game is not there, report it as not published yet. (An adjacent-month retry was considered and left out: the callback `endTime` matched the archive `end_time` exactly for both games tested.)
4. **Accept only completed standard games.** Reject anything where `rules !== "chess"` or where the game is not finished.
5. **Fall back gracefully.** If the callback endpoint fails, changes shape, or is unavailable, show a clear error and offer **PGN paste**. PGN paste is always available on the landing page.

Why this approach:

- The PGN, which is the data that matters, comes from the documented and stable API.
- Only the lookup from ID to players and date relies on undocumented behaviour. It is isolated in a single function, guarded by runtime validation of the response, and covered by tests.
- This is a **deliberate, documented** dependency, not a silent one, as AGENTS.md requires. It may break without notice, and the PGN fallback covers that case.

Request hygiene:

- Exactly 2 upstream requests per import, made one at a time, each with a timeout. Redirects are never followed.
- A generic, identifying `User-Agent` with **no personal contact details**.

---

## 2. Stockfish WebAssembly

Source: `nmrugg/stockfish.js`, release **v19.0.2** (Stockfish 19), published 2026-12-10.

| Build                     | Files                                   | Size         | Threads | Needs COOP/COEP |
| ------------------------- | --------------------------------------- | ------------ | ------- | --------------- |
| **Lite, single-threaded** | `stockfish-19-lite-single.js` + `.wasm` | **≈1.8 MiB** | No      | **No**          |
| Lite                      | `stockfish-19-lite.js` + `.wasm`        | ≈1.65 MiB    | Yes     | Yes             |
| Full, single-threaded     | `stockfish-19-single.js` + `.wasm`      | ≈94.6 MiB    | No      | No              |
| Full                      | `stockfish-19.js` + `.wasm`             | ≈94.5 MiB    | Yes     | Yes             |
| asm.js                    | `stockfish-19-asm.js`                   | ≈3 MiB       | No      | No              |

Findings:

- The full builds **exceed Cloudflare's 25 MiB limit for a single static asset**. Serving them would require R2, which is out of scope.
- The README itself recommends the lite single-threaded build. It uses a smaller network, so it is weaker than full Stockfish, but still far stronger than the players being reviewed.
- **Usage:** `new Worker('/stockfish/stockfish-19-lite-single.js')`, then send UCI commands with `postMessage` and read replies in `onmessage`. The `.wasm` file must sit next to the `.js` file and be served as `application/wasm`.

Decisions:

- Use **lite-single**. Vendor it into `public/stockfish/` together with its license and a link to its source.
- The engine script **is** the Web Worker, so no wrapper worker is needed. `src/engine/stockfish.ts` manages it directly, and the planned `stockfish.worker.ts` is dropped.
- Analyse each position **once** with `MultiPV 2`. The best line gives the best move and the evaluation before the move. The gap to the second line feeds great-move detection. The evaluation after a move is the next position's result, so it is reused rather than recomputed.

**Not yet verified:** how fast analysis runs on desktop and mobile at depths 12, 16 and 20. This is benchmarked in Phase 4.

---

## 3. React + Vite + Hono + Cloudflare Workers

The stack follows the official Cloudflare React guide:

- `@cloudflare/vite-plugin` runs the Worker in `workerd` during development and builds both the client and the Worker.
- `wrangler.jsonc` contains:
  - `main: "./worker/index.ts"`
  - `assets.not_found_handling: "single-page-application"`
  - `assets.run_worker_first: ["/api/*"]`

  This needs Wrangler 4.20 or later and the Vite plugin 1.7 or later.

- The Hono app is the Worker's default export.
- Static assets are served without running the Worker. A `_headers` file applies only to static assets, so headers on Worker responses are set in Hono.
- Hono's newer starter uses the beta `cf` CLI and `cloudflare.config.ts`. It is **not** used here.

Free-plan limits:

| Limit                | Value           | Relevance                          |
| -------------------- | --------------- | ---------------------------------- |
| Worker requests      | 100,000 per day | Only `/api/*` calls run the Worker |
| CPU time per request | 10 ms           | Archive parsing takes about 2 ms   |
| Subrequests          | 50 per request  | Import uses 2                      |
| Memory               | 128 MB          | Fine; no engine runs on the server |
| Static asset size    | 25 MiB per file | Lite engine is 1.8 MiB             |

Single-threaded Stockfish needs no COOP/COEP headers.

**Verified in Phase 2:** under `vite preview` (workerd), a `.wasm` static asset is served as `application/wasm`. The production deployment has not been checked yet.

---

## 4. Licensing

| Component                         | License                                       | Obligation                                                                                                   |
| --------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| This project                      | **MIT**                                       | —                                                                                                            |
| Stockfish / stockfish.js engine   | GPL-3.0 (non-engine stockfish.js code is MIT) | Ship the license text and a link to the exact source with the served engine files                            |
| chess.js                          | BSD-2-Clause                                  | Keep the copyright notice                                                                                    |
| react-chessboard, Recharts, Hono  | MIT                                           | Keep the notices                                                                                             |
| Lichess accuracy formula (`lila`) | AGPL-3.0 (the code)                           | Write an independent implementation of the published formula and credit the source. **Do not copy the code** |

Notes:

- **Why MIT and GPL can coexist here.** The engine runs as a separate program in its own Web Worker and talks to the app only through the UCI text protocol. It is shipped as an unmodified file alongside the MIT-licensed app (mere aggregation). The GPL obligations apply to the Stockfish files, not to the app code.
- **The accuracy formula.** It converts centipawns to win percentage, then scores each move as `103.1668 · e^(−0.04354 · Δwin) − 3.1669`. The exact constants are re-verified in Phase 5.
- **Chess.com's User Agreement has not been reviewed.** The API page only links to it. Read it before Phase 3 ships.
- **Chess.com brand.** Use standard chess annotation symbols (`!!`, `!`, `?!`, `?`, `??`) with original colours and icons. Do not use Chess.com artwork.

---

## 5. Risks and fallbacks

| Risk                                                                    | Fallback                                                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The undocumented `callback` endpoint changes or is blocked              | Validate its response at runtime, show a clear error, and offer PGN paste                                    |
| The game is not yet in the archive, or is filed under a different month | Report it as not published yet, then offer PGN paste                                                         |
| Chess.com rate-limits or blocks the app                                 | Make requests one at a time, use exactly 2 per import, use a timeout, and show user-facing errors            |
| Large archives hit the Worker CPU limit                                 | Not mitigated yet. Parsing a 1.27 MB month took ~1.6 ms; extremely active players may exceed the 10 ms limit |
| Analysis is slow on mobile                                              | Quick, Standard and Deep presets, a progress bar, and cancellation                                           |
| The lite network gives noisier evaluations                              | Clamp negative centipawn loss to 0, use win-percentage thresholds, and keep brilliant detection conservative |
| Variants and custom starting positions                                  | Accept standard chess only in the MVP                                                                        |

---

## 6. Phased plan and acceptance criteria

### Phase 2 — Foundation

Scope:

- Vite, React and TypeScript in strict mode; Tailwind; the Cloudflare Vite plugin; a Hono `/api/health` route.
- Vitest and React Testing Library; ESLint and Prettier.
- A CI workflow that does not deploy.
- README and an MIT LICENSE.

Done when:

- `npm run dev` serves the SPA and `/api/health`.
- `lint`, `format:check`, `typecheck`, `test` and `build` all pass.
- CI runs the same steps.
- The lockfile is committed.

### Phase 3 — Game import

Scope:

- URL validation.
- The hybrid retrieval strategy from Section 1.2.
- `POST /api/import`.
- PGN paste and validation with chess.js.

Done when:

- Unit tests cover every accepted URL form and every rejected one, including SSRF attempts.
- Integration tests with a mocked upstream cover: game found, game not found, `404`, `410`, `429`, timeout, variant, unfinished game, an oversized request body, and a changed callback response shape.
- A manual check against a real game succeeds.

### Phase 4 — Engine

Scope:

- The vendored lite-single engine.
- A UCI parser.
- Engine lifecycle: start, wait for ready, one analysis at a time, cancel, quit.
- An analyzer that walks the game and reports progress.

Done when:

- UCI parsing tests cover centipawn scores, mate scores, bound scores, principal variations, MultiPV lines and `bestmove`.
- Mock-engine tests cover progress, cancellation and cleanup.
- Benchmarks for desktop and mobile are recorded.

### Phase 5 — Analysis algorithms

Scope:

- Evaluation normalisation and win percentage.
- Configurable move classification.
- Win-percentage-based accuracy.
- Brilliant and great move heuristics.

Done when:

- Fixture tests pass for both colours, mate scores, terminal positions and forced moves.
- Sound and unsound sacrifices are told apart.
- The same input always gives the same output.
- The heuristics and their limits are documented.

### Phase 6 — User interface

Scope:

- The landing page and the analysis page, built from the components listed in AGENTS.md.

Done when:

- The game can be navigated with the keyboard.
- Every classification is shown with text and a symbol, not colour alone.
- The layout works at 375 px wide and on desktop.
- Loading, error and cancel states are visible.

### Phase 7 — Quality assurance

Scope:

- Playwright end-to-end tests.
- An accessibility review.
- A check of the security headers.
- A license and attribution page.
- Deployment documentation.

Done when:

- CI and the end-to-end tests pass.
- The production build runs under `wrangler dev`.

---

## 7. Decisions

| #   | Decision                                                                                                                                                                                                                           | Made by       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| 1   | Import takes the **game URL only**, using the hybrid strategy in Section 1.2. PGN paste is the fallback                                                                                                                            | Project owner |
| 2   | The project is licensed under **MIT**. Stockfish is shipped as a separate GPL-3.0 component                                                                                                                                        | Project owner |
| 3   | Chess.com requests carry **no personal contact information**                                                                                                                                                                       | Project owner |
| 4   | The engine is the lite single-threaded build, served as a static asset. There is no `stockfish.worker.ts` wrapper                                                                                                                  | Engineering   |
| 5   | Scaffolding uses `wrangler.jsonc` and the Cloudflare Vite plugin, not Hono's `cf` CLI starter                                                                                                                                      | Engineering   |
| 6   | TypeScript is pinned to 6.0.x, because typescript-eslint 8.x does not yet support TypeScript 7                                                                                                                                     | Engineering   |
| 7   | `@cloudflare/vite-plugin` is pinned to 1.x. Version 2.0 (2026-12-08) ignores `wrangler.jsonc` and requires `cloudflare.config.ts` and the beta `cf` CLI. The 1.x line is still maintained                                          | Engineering   |
| 8   | Each analysis preset caps search time per position (Quick 1 s, Standard 3 s, Deep 10 s) in addition to its depth. Uncapped depth 20 took 8 minutes for a sharp game, with one position taking 69 s; see `docs/engine-benchmark.md` | Engineering   |

## Sources

- [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api)
- [stockfish.js](https://github.com/nmrugg/stockfish.js)
- [Stockfish](https://github.com/official-stockfish/Stockfish)
- [Cloudflare: React on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/)
- [Cloudflare: Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/)
- [Cloudflare: single-page application routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
- [Cloudflare: static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/)
- [Cloudflare: Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Hono: Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers)
- [lichess-org/lila](https://github.com/lichess-org/lila)
