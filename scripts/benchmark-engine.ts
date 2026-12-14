/**
 * Times full-game analysis with the vendored Stockfish build, in Node.
 * Node runs the same WebAssembly on V8 as Chromium, so results approximate a desktop
 * browser on the same machine. Mobile devices must be measured separately.
 *
 * Usage: npm run bench:engine -- [path/to/game.pgn] [presets, e.g. quick,standard,deep]
 * A bare number instead of a preset name runs that depth with no time cap.
 */
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { analyzeGame } from '../src/engine/analyzer.ts';
import { ANALYSIS_PRESETS, ENGINE_CONFIG } from '../src/engine/config.ts';
import type { AnalysisPreset } from '../src/types/analysis.ts';
import { StockfishEngine } from '../src/engine/stockfish.ts';
import { parsePgn } from '../src/utils/pgn.ts';
import { createNodeEngineTransport } from './node-engine-transport.ts';

const pgnPath = process.argv[2] ?? 'tests/fixtures/pgn/kasparov-topalov-1999.pgn';
const runs = (process.argv[3] ?? 'quick,standard,deep').split(',').map((name) => {
  const preset: AnalysisPreset | undefined =
    name in ANALYSIS_PRESETS ? ANALYSIS_PRESETS[name as keyof typeof ANALYSIS_PRESETS] : undefined;
  return { name, depth: preset?.depth ?? Number(name), maxTimeMs: preset?.maxTimeMs };
});

const parsed = parsePgn(readFileSync(pgnPath, 'utf8'));
if (!parsed.ok) throw new Error(`Invalid PGN: ${parsed.error.code}`);
const game = parsed.game;

console.log(
  `Game: ${pgnPath} (${String(game.moves.length)} plies, ${String(game.moves.length + 1)} positions)`,
);
console.log(
  `CPU: ${cpus()[0]?.model ?? 'unknown'}; Node ${process.version}; MultiPV ${String(ENGINE_CONFIG.multiPv)}`,
);
console.log('');
console.log(
  '| Run | Depth | Time cap (ms) | Total (s) | Mean per position (ms) | Slowest position (ms) | Positions below target depth |',
);
console.log('|---|---|---|---|---|---|---|');

for (const { name, depth, maxTimeMs } of runs) {
  const engine = new StockfishEngine(createNodeEngineTransport, {
    initTimeoutMs: ENGINE_CONFIG.initTimeoutMs,
  });
  try {
    await engine.init();
    const timings: number[] = [];
    let last = performance.now();
    const start = last;
    const result = await analyzeGame(game, engine, {
      depth,
      ...(maxTimeMs === undefined ? {} : { maxTimeMs }),
      multiPv: ENGINE_CONFIG.multiPv,
      onProgress: ({ completed }) => {
        const now = performance.now();
        if (completed > 0) timings.push(now - last);
        last = now;
      },
    });
    const total = performance.now() - start;
    const mean = total / timings.length;
    const slowest = Math.max(...timings);
    const shallow = result.positions.filter((p) => p.terminal === null && p.depth < depth).length;
    console.log(
      `| ${name} | ${String(depth)} | ${String(maxTimeMs ?? '—')} | ${(total / 1000).toFixed(1)} | ${mean.toFixed(0)} | ${slowest.toFixed(0)} | ${String(shallow)} |`,
    );
  } finally {
    engine.dispose();
  }
}
