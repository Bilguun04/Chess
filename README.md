# Chess Analyzer

Paste your chess game. Get unlimited free game reviews. No account required.

Chess Analyzer is a free, lightweight web app that reviews completed Chess.com games. Stockfish runs in **your browser** (WebAssembly in a Web Worker). A small Cloudflare Worker only imports games.

> **Status:** Phase 2 (project foundation) is complete. Game import, engine analysis and the review UI are not built yet. See [the Phase 1 feasibility report](docs/phase-1-technical-feasibility.md) for the roadmap and the decisions behind it.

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

## Deployment

The app deploys to Cloudflare Workers with static assets (`npx wrangler deploy` after `npm run build`).

**Nothing is deployed automatically.** CI only runs checks.

## License

[MIT](LICENSE). Third-party components keep their own licenses. Stockfish, which will be added in Phase 4, is GPL-3.0 and is shipped as a separate component with its license and source link.
