# Chess Analyzer

Paste your chess game. Get unlimited free game reviews. No account required.

Chess Analyzer is a free, lightweight web app that reviews completed Chess.com games. Stockfish runs in **your browser** (WebAssembly in a Web Worker). A small Cloudflare Worker only imports games.

> **Status:** Phase 7 (quality assurance) is complete: end-to-end tests in Chromium, Firefox and WebKit (CI), accessibility and security fixes, license notices and a deployment guide. See [docs/phase-7-quality-review.md](docs/phase-7-quality-review.md) for results and open items. How moves are rated: [docs/analysis-algorithms.md](docs/analysis-algorithms.md). See [the Phase 1 feasibility report](docs/phase-1-technical-feasibility.md) for the roadmap and the decisions behind it.

## Stack

| Layer    | Tools                                                                                |
| -------- | ------------------------------------------------------------------------------------ |
| Frontend | React, Vite, TypeScript (strict), Tailwind CSS, react-chessboard, Recharts, chess.js |
| API      | Hono on Cloudflare Workers (`/api/*` only)                                           |
| Engine   | Stockfish 19 lite, single-threaded WASM, in a Web Worker                             |
| Quality  | Vitest, React Testing Library, ESLint, Prettier, GitHub Actions                      |

## Requirements

- Node.js 24 LTS (see `.nvmrc`). Node 22.19+ also works.
- npm

## Getting started

```sh
npm ci
npm run dev        # Vite dev server; the Worker runs locally in workerd
```

Then open the URL Vite prints. `GET /api/health` should return `{"status":"ok"}`.

## Scripts

| Script                            | What it does                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run dev`                     | Starts the dev server (frontend and API)                                                                     |
| `npm run build`                   | Type-checks, then builds the client and the Worker into `dist/`                                              |
| `npm run preview`                 | Builds, then serves the production output locally in workerd                                                 |
| `npm run typecheck`               | Runs `tsc -b` across the app, Worker and config projects                                                     |
| `npm run lint`                    | Runs ESLint (type-aware)                                                                                     |
| `npm run format` / `format:check` | Formats with Prettier, or checks formatting                                                                  |
| `npm test`                        | Runs unit and integration tests once with Vitest                                                             |
| `npm run test:e2e`                | Builds, then runs the Playwright end-to-end tests against `vite preview`. First run `npx playwright install` |
| `npm run notices`                 | Regenerates `public/third-party-notices.txt` (`-- --check` to verify)                                        |
| `npm run bench:engine`            | Times full-game analysis with the real engine (see `docs/engine-benchmark.md`)                               |
| `npm run cf-typegen`              | Regenerates `worker-configuration.d.ts` after changing `wrangler.jsonc`                                      |

## Project layout

```text
src/           React app (browser)
  pages/       Landing page and analysis page (the analysis page loads on demand)
  components/  Board, evaluation bar, move list, graph, summary
  hooks/       Move navigation and the analysis run (engine lifecycle, progress, cancel)
  engine/      Stockfish lifecycle, UCI parsing, game analysis and review (no React)
worker/        Hono API (Cloudflare Worker)
public/stockfish/  Vendored Stockfish build (GPL-3.0, see SOURCE.md)
scripts/       Engine benchmark and the Node engine transport used by tests
tests/         unit/ and integration/ (Vitest; *.test.tsx in jsdom, *.test.ts in Node), e2e/ (Playwright)
docs/          Engineering reports and decisions
```

## How requests are routed

`wrangler.jsonc` sends `/api/*` to the Worker first. Every other path is a static asset. Unknown paths serve `index.html`, so client-side routes work. The Worker never runs chess analysis.

## API

### `POST /api/import`

Imports a completed standard chess game from a Chess.com game URL.

```http
POST /api/import
Content-Type: application/json

{ "url": "https://www.chess.com/game/live/189560631320" }
```

Accepted URLs: `https://(www.)chess.com` with `/game/{live|daily}/{id}`, `/analysis/game/{live|daily}/{id}`, or `/{live|daily}/game/{id}`.

A successful response (`200`) is an `ImportedGame` (see [src/types/chess.ts](src/types/chess.ts)) containing the players, the result and the PGN. Errors return `{ "error": { "code", "message" } }`:

| Status          | Codes                                                           |
| --------------- | --------------------------------------------------------------- |
| 400             | `INVALID_REQUEST`, `INVALID_URL`                                |
| 404             | `GAME_NOT_FOUND`, `GAME_NOT_AVAILABLE_YET`                      |
| 413             | `PAYLOAD_TOO_LARGE`                                             |
| 415             | `INVALID_REQUEST` (body is not JSON)                            |
| 422             | `GAME_NOT_FINISHED`, `UNSUPPORTED_VARIANT`                      |
| 502 / 503 / 504 | `UPSTREAM_ERROR` / `UPSTREAM_RATE_LIMITED` / `UPSTREAM_TIMEOUT` |

**How it works.** Chess.com documents no endpoint for a single game, so the Worker first calls Chess.com's **undocumented** `callback` endpoint to find the players and end date. It then takes the PGN from the **documented** monthly archive. The undocumented step may break without notice; pasting the PGN always works as a fallback. See [the feasibility report, section 1.2](docs/phase-1-technical-feasibility.md#12-retrieval-strategy-decided).

## Chess engine

Stockfish runs entirely in the user's browser as a Web Worker. Nothing is analyzed on the server.

- **Build:** Stockfish.js 19.0.2, the lite single-threaded build (≈1.8 MiB). It needs no cross-origin isolation headers. The files are in `public/stockfish/`, unmodified, with their GPL-3.0 license and source link.
- **Presets:** each position is searched to a target depth, with a time cap so one hard position cannot stall the review.

  | Preset   | Depth | Time cap per position |
  | -------- | ----- | --------------------- |
  | Quick    | 12    | 1 s                   |
  | Standard | 16    | 3 s                   |
  | Deep     | 20    | 10 s                  |

- **Per position:** two engine lines (MultiPV 2). Repeated positions are searched once. Checkmate and stalemate positions are scored without a search.
- **Benchmarks:** see [docs/engine-benchmark.md](docs/engine-benchmark.md).

## Using the analysis page

- **Navigate:** the buttons under the board, a click on any move or on the graph, or the ← → Home End keys.
- **Board:** the last move is highlighted; the arrow shows the engine's best move in the displayed position.
- **Depth:** analysis starts automatically (Quick on phones and touch devices, Standard elsewhere). Cancel it, or pick another depth and re-analyze.
- **Layout:** one column on phones; two columns on desktops and on landscape screens at least 640 px wide.

## Deployment

The app deploys to Cloudflare Workers with static assets (`npx wrangler deploy` after `npm run build`). Step-by-step guide, custom domain, verification and rollback: [docs/deployment.md](docs/deployment.md).

**Nothing is deployed automatically.** CI only runs checks.

## License

[MIT](LICENSE). Third-party components keep their own licenses; their full notices are in `public/third-party-notices.txt`, served at `/third-party-notices.txt`. Stockfish (`public/stockfish/`) is GPL-3.0 and is shipped unmodified as a separate component with its license and source link.
