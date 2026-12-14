/**
 * Runs the vendored browser Stockfish build in Node (as a child process speaking UCI on
 * stdin/stdout) so tests and benchmarks exercise the exact engine the app ships.
 *
 * The build is a CommonJS script, but this package is `"type": "module"`, so it is copied
 * to a temporary directory with a `.cjs` extension. It locates its `.wasm` by base name.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EngineTransport } from '../src/engine/transport.ts';

const ENGINE_BASENAME = 'stockfish-19-lite-single';
const VENDOR_DIR = fileURLToPath(new URL('../public/stockfish/', import.meta.url));

export function createNodeEngineTransport(): EngineTransport {
  const dir = mkdtempSync(join(tmpdir(), 'stockfish-'));
  copyFileSync(join(VENDOR_DIR, `${ENGINE_BASENAME}.js`), join(dir, `${ENGINE_BASENAME}.cjs`));
  copyFileSync(join(VENDOR_DIR, `${ENGINE_BASENAME}.wasm`), join(dir, `${ENGINE_BASENAME}.wasm`));

  const child = spawn(process.execPath, [join(dir, `${ENGINE_BASENAME}.cjs`)], {
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  let lineListener: (line: string) => void = () => undefined;
  let errorListener: (error: Error) => void = () => undefined;
  let terminated = false;
  let buffer = '';

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk;
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      lineListener(buffer.slice(0, newline).trim());
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
    }
  });
  child.on('error', (error) => {
    errorListener(error);
  });
  child.on('exit', (code) => {
    if (!terminated) errorListener(new Error(`Engine exited unexpectedly (code ${String(code)})`));
  });

  return {
    send: (command) => {
      if (!terminated) child.stdin.write(`${command}\n`);
    },
    onLine: (listener) => {
      lineListener = listener;
    },
    onError: (listener) => {
      errorListener = listener;
    },
    terminate: () => {
      if (terminated) return;
      terminated = true;
      child.kill();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
