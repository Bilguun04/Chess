# Chess Analyzer

Paste your chess game. Get unlimited free game reviews. No account required.

Chess Analyzer is a free, lightweight web app that reviews completed Chess.com games. Stockfish runs in **your browser** (WebAssembly in a Web Worker). A small Cloudflare Worker only imports games.

> **Status:** Phase 3 (game import) is complete. Engine analysis and the review UI are not built yet. See [the Phase 1 feasibility report](docs/phase-1-technical-feasibility.md) for the roadmap and the decisions behind it.

## Stack

| Layer    | Tools                                                           |
| -------- | --------------------------------------------------------------- |
| Frontend | React, Vite, TypeScript (strict), Tailwind CSS                  |
| API      | Hono on Cloudflare Workers (`/api/*` only)                      |
| Engine   | Stockfish (WASM), coming in Phase 4                             |
| Quality  | Vitest, React Testing Library, ESLint, Prettier, GitHub Actions |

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

| Script                            | What it does                                                            |
| --------------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`                     | Starts the dev server (frontend and API)                                |
| `npm run build`                   | Type-checks, then builds the client and the Worker into `dist/`         |
| `npm run preview`                 | Builds, then serves the production output locally in workerd            |
| `npm run typecheck`               | Runs `tsc -b` across the app, Worker and config projects                |
| `npm run lint`                    | Runs ESLint (type-aware)                                                |
| `npm run format` / `format:check` | Formats with Prettier, or checks formatting                             |
| `npm test`                        | Runs unit and integration tests once with Vitest                        |
| `npm run cf-typegen`              | Regenerates `worker-configuration.d.ts` after changing `wrangler.jsonc` |

## Project layout

```text
src/           React app (browser)
worker/        Hono API (Cloudflare Worker)
tests/         unit/ and integration/ tests (*.test.tsx run in jsdom, *.test.ts in Node)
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

## Deployment

The app deploys to Cloudflare Workers with static assets (`npx wrangler deploy` after `npm run build`).

**Nothing is deployed automatically.** CI only runs checks.

## License

[MIT](LICENSE). Third-party components keep their own licenses. Stockfish, which will be added in Phase 4, is GPL-3.0 and is shipped as a separate component with its license and source link.
