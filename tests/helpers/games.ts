import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ParsedGame } from '../../src/types/chess.ts';
import { parsePgn } from '../../src/utils/pgn.ts';

/** Resolved from the project root: in jsdom, import.meta.url is not a file URL. */
const FIXTURES = join(process.cwd(), 'tests', 'fixtures', 'pgn');

export function readFixture(name: string): string {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

export function parsedFixture(name: string): ParsedGame {
  const result = parsePgn(readFixture(name));
  if (!result.ok) throw new Error(`Fixture ${name}: ${result.error.code}`);
  return result.game;
}
