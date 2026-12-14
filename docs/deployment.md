# Deployment

The whole app is **one Cloudflare Worker with static assets**:

- the React app and the Stockfish files are static assets;
- the Worker runs only for `/api/*`, the game import.

There are no databases, KV, R2, secrets or environment variables, and no server-side analysis.

**Nothing deploys automatically.** CI only runs checks. Every step below that changes Cloudflare (deploy, custom domain, rollback) is a manual action by the project owner.

## Prerequisites

- A Cloudflare account. The Workers Free plan is enough to start.
- Node.js 24 (`.nvmrc`) and `npm ci`.
- Log in once: `npx wrangler login`. This opens a browser to authorize Wrangler on your account.
- Optional: turn off Wrangler's anonymous usage telemetry with `npx wrangler telemetry disable`, or set `WRANGLER_SEND_METRICS=false`.

## Before every deploy

Run the same checks as CI:

```sh
npm run lint && npm run format:check && npx wrangler types --check \
  && npm run notices -- --check && npm run typecheck && npm test && npm run test:e2e
```

`npm run test:e2e` builds the app and tests it with `vite preview`, which runs the real Worker and header rules locally. Locally it covers Chromium and Firefox. WebKit needs extra system libraries: `sudo npx playwright install-deps webkit`. CI covers all three browsers.

## Deploy

```sh
npm run build
npx wrangler deploy --dry-run   # optional: shows what would be uploaded, uploads nothing
npx wrangler deploy
```

`npm run build` writes the Worker and its generated config to `dist/`. `wrangler deploy` picks that config up automatically through `.wrangler/deploy/config.json`. The first deploy creates the Worker `chess-analyzer` and serves it at `https://chess-analyzer.<your-subdomain>.workers.dev`.

## Custom domain (`chess.bilguuntegshbayar.com`)

This requires the `bilguuntegshbayar.com` zone to be on the same Cloudflare account. It creates a DNS record, so do it only when you intend to go live.

Either:

- **Dashboard:** Workers & Pages → `chess-analyzer` → Settings → Domains & Routes → Add → Custom domain → `chess.bilguuntegshbayar.com`.
- **Config:** add this to `wrangler.jsonc`, then run `npx wrangler deploy`:

  ```jsonc
  "routes": [{ "pattern": "chess.bilguuntegshbayar.com", "custom_domain": true }]
  ```

Cloudflare creates the DNS record and the certificate.

## Verify a deployment

Replace `$SITE` with the deployed origin.

```sh
# Security headers on the page
curl -sI $SITE/ | grep -iE 'content-security-policy|x-frame-options|x-content-type-options|referrer-policy'

# The engine is served as WebAssembly
curl -sI $SITE/stockfish/stockfish-19-lite-single.wasm | grep -i content-type   # application/wasm

# The import API rejects anything but Chess.com game links (expect 400 INVALID_URL)
curl -s -X POST $SITE/api/import -H 'content-type: application/json' -d '{"url":"https://example.com/"}'

# License notices are published
curl -s $SITE/third-party-notices.txt | head -5
```

Then open the site on a desktop browser and on a phone. Import a recent completed game by link, and paste a PGN.

## Roll back

```sh
npx wrangler versions list          # recent versions with their IDs
npx wrangler rollback <version-id>  # serve an earlier version again
```

## Costs and limits

- Static asset requests (the app and the engine files) do not run the Worker. Only `/api/import` does, once per imported game. See [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) for current plan limits.
- The largest asset is the engine (`.wasm`, about 1.8 MB). Static assets have a per-file size limit; check [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) if the engine is ever upgraded.
- The Worker calls Chess.com at most twice per import: the game-lookup endpoint (undocumented), then the monthly archive (documented). It sends no personal data; the User-Agent is `chess-analyzer/0.1`. If Chess.com rate-limits it, users see a clear message and can paste the PGN instead.

## Headers

Response headers are set in `public/_headers` and verified by `tests/e2e/security.spec.ts`. The Content Security Policy only allows this origin, plus `'wasm-unsafe-eval'` so the engine's WebAssembly can compile. Pages cannot be framed. If a future change needs another origin, such as an analytics or font host, update the policy deliberately and its test with it.
