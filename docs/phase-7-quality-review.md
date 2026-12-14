# Phase 7: quality review

Date: 2026-12-13. Scope: end-to-end tests, browser and device compatibility, accessibility, security, licensing, performance and deployment readiness.

## End-to-end tests

**Setup:** Playwright (`npm run test:e2e`, `playwright.config.ts`) against the production build, served by `vite preview`. That runs the real Worker and the real response headers. Stockfish is the real WebAssembly engine in its Web Worker. `/api/import` is mocked per test, so no test contacts Chess.com.

**Guard on every test:** the test fails if the page logs a console error or throws. Browsers report blocked Content Security Policy requests as console errors, so policy violations fail tests too. The one exception is the log line for expected 4xx responses.

| Spec                    | Covers                                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `review.spec.ts`        | Import by link → board → progress → cancel → re-analyze at another depth → finished review (accuracy, graph, classifications, engine line); PGN review to checkmate; buttons, move list and keyboard navigation; Back button; import failures (not found, rate limited) with PGN fallback; unfinished PGN rejected |
| `layout.spec.ts`        | No horizontal scrolling; board square, at least 240 px and fully on screen with its controls; tap targets at least 44 px                                                                                                                                                                                           |
| `accessibility.spec.ts` | axe WCAG 2.1 A/AA scans of the landing page (also with an error shown) and of the analysis page; keyboard-only landing page; reduced-motion smoke test                                                                                                                                                             |
| `security.spec.ts`      | Security headers, engine MIME type and caching, import API rejects non-Chess.com URLs, client-side route fallback, license notices published                                                                                                                                                                       |

**Results:** run locally on 2026-12-13 against `desktop-chromium`, `desktop-firefox` and `mobile-chromium` (Pixel 7 emulation): all passed. `mobile-webkit` (iPhone 15 emulation, Safari's engine) needs system libraries that are not installed on the development machine. It runs in CI, which installs them.

## Browser and device compatibility

| Environment                                         | How it was checked                            | Result      |
| --------------------------------------------------- | --------------------------------------------- | ----------- |
| Chromium, desktop (1280×720)                        | E2E suite                                     | Pass        |
| Firefox, desktop                                    | E2E suite                                     | Pass        |
| Chromium, phone emulation (Pixel 7)                 | E2E suite                                     | Pass        |
| WebKit, phone emulation (iPhone 15)                 | E2E suite in CI only                          | Not yet run |
| Chrome at 390, 667, 768, 844, 1280 and 1440 px wide | Screenshots (Phase 6), portrait and landscape | Pass        |
| Real phones and tablets, Safari on macOS and iOS    | Not checked                                   | **Open**    |

Emulation checks layout and behavior, not speed. See [engine-benchmark.md](engine-benchmark.md): DevTools CPU throttling does not slow the engine's Web Worker.

## Accessibility

**Found by axe and fixed:**

- **Low contrast:** small grey text, and the Best, Brilliant and Mistake badges, were below 4.5:1. Each was darkened one shade; all badge and text colors now meet WCAG AA.
- **Board pieces:** react-chessboard renders every piece as a draggable button, even with dragging off. That added 32 unnamed, non-working controls to the tab order and to screen readers. The board is display-only, so it is now `inert` and labelled as an image ("Chess board after e4"). Navigation goes through the move list and buttons.

**Built in (Phase 6, verified here):**

- Move ratings are shown with a symbol and a word, not color alone.
- Visible focus ring.
- All navigation works by keyboard: ← → Home End, plus the buttons.
- Moves are named buttons ("24. Rxd4, Brilliant"), with `aria-current` on the displayed move.
- The current move panel is announced politely (`aria-live`).
- Evaluation bar exposed as a meter; progress bar with a value.
- Form errors are linked to their fields (`aria-invalid`, `aria-describedby`).
- Page language set.
- The board does not animate when the system asks for reduced motion.

**Open:**

- **No real screen reader test yet** (VoiceOver, NVDA, TalkBack). axe finds only part of what real users hit.
- **The board position is not described square by square.** A screen-reader user follows the game through the move list.
- **The evaluation graph is mouse/touch only.** The move list offers the same navigation by keyboard.

## Security

**Response headers** (`public/_headers`, verified by `security.spec.ts`):

- A Content Security Policy allowing only this origin, plus `'wasm-unsafe-eval'` for the engine. Inline styles are allowed only through React's style properties, which CSP does not block.
- `frame-ancestors 'none'`, `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.
- `Referrer-Policy`, a restrictive `Permissions-Policy` and `Cross-Origin-Opener-Policy`.

**Import API** (re-reviewed `worker/`):

- Only `https://(www.)chess.com` game URLs are accepted; the URL is reduced to a type and a numeric ID.
- Upstream requests are built only from fixed Chess.com origins. User input is never fetched, so there is no request forgery.
- Usernames taken from upstream responses are checked before they are used in an archive URL.
- Redirects are never followed. Each upstream call has an 8 s timeout.
- Request bodies are capped at 2 KB and URLs at 512 characters.
- No personal data is sent upstream (User-Agent `chess-analyzer/0.1`).
- The API sends no CORS headers, so other sites' pages cannot read its responses. They could still trigger an import, which only costs Chess.com lookups; this is covered by the rate-limiting risk below.

**Client:**

- No user content is rendered as HTML.
- Games are kept in memory only; nothing is stored.

**Dependencies:** `npm audit` reported 0 known vulnerabilities on 2026-12-13.

**Risks accepted for the MVP:**

- **No rate limiting on `/api/import`.** Anyone can send many imports, each causing up to two Chess.com requests. Chess.com's own limits make this fail safely: users see a rate-limit message. If abuse appears, add a Cloudflare rate-limiting rule. That is a Cloudflare configuration change, so it needs the owner's approval.
- **Undocumented Chess.com endpoint.** The game lookup may change without notice; the PGN fallback always works. See the Phase 1 report.

## Licensing

- **The project:** MIT (`LICENSE`).
- **Everything shipped to users** is listed with its full license text in `public/third-party-notices.txt`, served at `/third-party-notices.txt` and linked from the landing page. It is generated by `npm run notices`, and CI fails if it is out of date.

| Component                                    | License                                                                                                      | Notes                                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stockfish 19 (`public/stockfish/`)           | GPL-3.0                                                                                                      | Separate program, shipped unmodified with its license and source link (`SOURCE.md`)                                                                                                   |
| Chess piece images (inside react-chessboard) | BSD-3-Clause, chosen from the author's GFDL / CC BY-SA 3.0 / GPL-2.0+ / BSD offer                            | The pieces are the "Cburnett" set from Wikimedia Commons; the path data was matched against the original file `Chess_plt45.svg`. react-chessboard's MIT license does not mention them |
| 51 npm production packages                   | MIT (36), ISC (11), BSD-2-Clause (chess.js), BSD-3-Clause (d3-ease), 0BSD (tslib), and one MIT/ISC/BSD-3 mix | All permissive, so all compatible with MIT. The BSD and ISC notices travel with the minified bundle through the notices file                                                          |
| Accuracy formula                             | —                                                                                                            | An independent re-implementation of the Lichess method, with constants from MIT-licensed scalachess; credited in the code and `docs/analysis-algorithms.md`                           |

Development-only tools (Playwright Apache-2.0, axe-core MPL-2.0, and others) are not shipped.

## Performance

See [engine-benchmark.md](engine-benchmark.md). Measured in the browser: a Quick review of a sharp 88-position game takes 7.4 s in Chromium and 6.5 s in Firefox on a 4-core laptop. Standard takes about 1 minute.

The landing page downloads 84 KB of gzipped JavaScript. The analysis page adds 149 KB, plus the 1.8 MB engine when a game is opened.

## Deployment readiness

See [deployment.md](deployment.md). `wrangler deploy --dry-run` builds a valid bundle (13 static files plus the Worker, no bindings). Nothing has been deployed.

## Open items

1. Run the suite with WebKit (in CI, or locally after `sudo npx playwright install-deps webkit`).
2. Test on real phones (iOS Safari, Android Chrome) and with a screen reader, and measure engine speed on a phone.
3. Deploy, then run the post-deploy checks in `deployment.md`. This needs the owner's go-ahead.
