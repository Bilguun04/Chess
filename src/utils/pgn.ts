import { Chess } from 'chess.js';
import type { ChessMove, GameResult, ParsedGame, Player } from '../types/chess.ts';

export const PGN_LIMITS = {
  /** Generous for any real game (a long game with clock comments is ~20 KB). */
  maxLength: 100_000,
} as const;

export type PgnErrorCode =
  'EMPTY' | 'TOO_LARGE' | 'INVALID_PGN' | 'UNSUPPORTED_VARIANT' | 'NO_MOVES' | 'GAME_NOT_FINISHED';

export interface PgnError {
  code: PgnErrorCode;
  message: string;
}

export type PgnParseResult = { ok: true; game: ParsedGame } | { ok: false; error: PgnError };

const MESSAGES: Record<PgnErrorCode, string> = {
  EMPTY: 'Paste a PGN to analyze.',
  TOO_LARGE: 'That PGN is too large. Paste a single game.',
  INVALID_PGN: 'That PGN could not be read. Check that it is a single, valid standard chess game.',
  UNSUPPORTED_VARIANT: 'Only standard chess games can be analyzed.',
  NO_MOVES: 'That game has no moves to analyze.',
  GAME_NOT_FINISHED: 'Only completed games can be analyzed.',
};

function fail(code: PgnErrorCode): PgnParseResult {
  return { ok: false, error: { code, message: MESSAGES[code] } };
}

const VARIANT_HEADER = /^\[Variant\s+"([^"]*)"\]/im;

/**
 * Parses and validates a single completed standard chess game and reconstructs the
 * position before and after every move. Chess rules and PGN syntax are delegated
 * to chess.js.
 */
export function parsePgn(input: string): PgnParseResult {
  const pgn = input.trim();
  if (pgn === '') return fail('EMPTY');
  if (pgn.length > PGN_LIMITS.maxLength) return fail('TOO_LARGE');

  // Checked before loading: chess.js cannot represent most variants and would
  // otherwise report them as a generic parse error.
  const variant = VARIANT_HEADER.exec(pgn)?.[1]?.trim().toLowerCase();
  if (variant !== undefined && variant !== 'standard') return fail('UNSUPPORTED_VARIANT');

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return fail('INVALID_PGN');
  }

  const history = chess.history({ verbose: true });
  const first = history[0];
  if (first === undefined) return fail('NO_MOVES');

  const headers = chess.getHeaders();
  const result = resolveResult(headers['Result'], chess);
  if (!result) return fail('GAME_NOT_FINISHED');

  const moves: ChessMove[] = history.map((move, index) => ({
    ply: index + 1,
    moveNumber: Number(move.before.split(' ')[5] ?? '1'),
    color: move.color,
    san: move.san,
    uci: move.lan,
    fenBefore: move.before,
    fenAfter: move.after,
  }));

  return {
    ok: true,
    game: {
      headers,
      white: toPlayer(headers['White'], headers['WhiteElo'], 'White'),
      black: toPlayer(headers['Black'], headers['BlackElo'], 'Black'),
      result,
      startFen: first.before,
      finalFen: chess.fen(),
      moves,
    },
  };
}

/**
 * Trusts an explicit result tag. Otherwise ("*" or missing) the game only counts as
 * completed if the final position itself ends the game.
 */
function resolveResult(tag: string | undefined, chess: Chess): GameResult | null {
  if (tag === '1-0' || tag === '0-1' || tag === '1/2-1/2') return tag;
  if (chess.isCheckmate()) return chess.turn() === 'w' ? '0-1' : '1-0';
  if (chess.isDraw()) return '1/2-1/2';
  return null;
}

function toPlayer(name: string | undefined, elo: string | undefined, fallback: string): Player {
  const username = name && name !== '?' ? name : fallback;
  const rating = elo !== undefined && /^\d{1,4}$/.test(elo) ? Number(elo) : null;
  return { username, rating };
}
