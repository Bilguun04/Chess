# Stockfish engine files

These files are distributed **unmodified** from the stockfish.js project and are
licensed under the **GNU General Public License v3.0** (see `Copying.txt`). They are
not covered by this project's MIT license.

| File | SHA-256 |
|---|---|
| `stockfish-19-lite-single.js` | `2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c` |
| `stockfish-19-lite-single.wasm` | `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de` |

- **Build:** Stockfish.js 19.0.2, "lite, single-threaded" (Stockfish 19 with a small NNUE network by Chris Bao, sscg13)
- **Release:** https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2
- **Complete corresponding source:** https://github.com/nmrugg/stockfish.js/tree/v19.0.2
- **Upstream engine:** https://github.com/official-stockfish/Stockfish

To update: download both files from a newer release, verify them against the digests
GitHub publishes for the release assets, replace them here, and update this table and the
engine path in `src/engine/config.ts`.
