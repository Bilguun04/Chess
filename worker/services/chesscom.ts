/**
 * Chess.com game retrieval (strategy: docs/phase-1-technical-feasibility.md, section 1.2).
 *
 * Chess.com documents no endpoint that returns a single game by ID, so import is a
 * two-step hybrid:
 *  1. UNDOCUMENTED: `www.chess.com/callback/{live|daily}/game/{id}` resolves the ID to
 *     the players, the end time and whether the game is finished. Only those fields are
 *     read, and the response shape is validated, because it may change without notice.
 *  2. DOCUMENTED: the PubAPI monthly archive of the white player
 *     (`api.chess.com/pub/player/{username}/games/{YYYY}/{MM}`) provides the PGN.
 *
 * Every request is built from a fixed trusted origin plus validated path segments.
 */
import type { ImportError, ImportErrorCode } from '../../src/types/api.ts';
import type { GameResult, GameType, ImportedGame, Player } from '../../src/types/chess.ts';
import { CHESS_COM_ORIGINS } from '../config.ts';
import { isValidChessComUsername, type ChessComGameRef } from '../validation.ts';
import { asRecord } from '../../src/utils/guards.ts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ChessComClientOptions {
  fetch: FetchLike;
  timeoutMs: number;
  userAgent: string;
}

export type ImportOutcome = { ok: true; game: ImportedGame } | { ok: false; error: ImportError };

type Failure = { ok: false; error: ImportError };
type Step<T> = { ok: true; value: T } | Failure;

const MESSAGES: Record<ImportErrorCode, string> = {
  INVALID_REQUEST: 'The request was invalid.',
  PAYLOAD_TOO_LARGE: 'The request was too large.',
  INVALID_URL: 'That is not a supported Chess.com game URL.',
  GAME_NOT_FOUND: 'Chess.com has no game at that URL.',
  GAME_NOT_FINISHED: 'Only completed games can be analyzed.',
  GAME_NOT_AVAILABLE_YET:
    'Chess.com has not published this game yet. Try again in a few minutes, or paste the PGN.',
  UNSUPPORTED_VARIANT: 'Only standard chess games can be analyzed.',
  UPSTREAM_RATE_LIMITED: 'Chess.com is limiting requests right now. Try again shortly.',
  UPSTREAM_TIMEOUT: 'Chess.com took too long to respond. Try again, or paste the PGN.',
  UPSTREAM_ERROR: 'Could not retrieve the game from Chess.com. Try again, or paste the PGN.',
};

export function importError(code: ImportErrorCode): ImportError {
  return { code, message: MESSAGES[code] };
}

function fail(code: ImportErrorCode): Failure {
  return { ok: false, error: importError(code) };
}

export async function importChessComGame(
  ref: ChessComGameRef,
  options: ChessComClientOptions,
): Promise<ImportOutcome> {
  const lookup = await lookUpGame(ref, options);
  if (!lookup.ok) return lookup;
  if (!lookup.value.isFinished) return fail('GAME_NOT_FINISHED');

  const archived = await findInMonthlyArchive(ref, lookup.value, options);
  if (!archived.ok) return archived;
  return { ok: true, game: archived.value };
}

// ---------------------------------------------------------------------------
// Step 1: undocumented callback lookup
// ---------------------------------------------------------------------------

interface GameLookup {
  isFinished: boolean;
  /** Unix seconds. */
  endTime: number;
  whiteUsername: string;
}

async function lookUpGame(
  ref: ChessComGameRef,
  options: ChessComClientOptions,
): Promise<Step<GameLookup>> {
  const url = `${CHESS_COM_ORIGINS.web}/callback/${ref.gameType}/game/${ref.gameId}`;
  const body = await getJson(url, options, { 404: 'GAME_NOT_FOUND' });
  if (!body.ok) return body;

  const lookup = parseCallbackBody(body.value);
  return lookup ? { ok: true, value: lookup } : fail('UPSTREAM_ERROR');
}

function parseCallbackBody(body: unknown): GameLookup | null {
  const game = asRecord(asRecord(body)?.['game']);
  const headers = asRecord(game?.['pgnHeaders']);
  const isFinished = game?.['isFinished'];
  const endTime = game?.['endTime'];
  const white = headers?.['White'];

  if (typeof isFinished !== 'boolean') return null;
  if (typeof white !== 'string' || !isValidChessComUsername(white)) return null;
  if (typeof endTime !== 'number' || !Number.isSafeInteger(endTime) || endTime <= 0) return null;
  return { isFinished, endTime, whiteUsername: white };
}

// ---------------------------------------------------------------------------
// Step 2: documented monthly archive
// ---------------------------------------------------------------------------

async function findInMonthlyArchive(
  ref: ChessComGameRef,
  lookup: GameLookup,
  options: ChessComClientOptions,
): Promise<Step<ImportedGame>> {
  // Archives are filed by the UTC month in which the game ended.
  const ended = new Date(lookup.endTime * 1000);
  const year = String(ended.getUTCFullYear());
  const month = String(ended.getUTCMonth() + 1).padStart(2, '0');
  const username = encodeURIComponent(lookup.whiteUsername.toLowerCase());
  const url = `${CHESS_COM_ORIGINS.api}/pub/player/${username}/games/${year}/${month}`;

  const body = await getJson(url, options, {
    404: 'GAME_NOT_AVAILABLE_YET',
    410: 'GAME_NOT_FOUND',
  });
  if (!body.ok) return body;

  const games = asRecord(body.value)?.['games'];
  if (!Array.isArray(games)) return fail('UPSTREAM_ERROR');

  const canonicalUrl = canonicalGameUrl(ref.gameType, ref.gameId);
  const entry = games.map(asRecord).find((game) => game?.['url'] === canonicalUrl);
  if (!entry) return fail('GAME_NOT_AVAILABLE_YET');

  return toImportedGame(ref, canonicalUrl, entry);
}

function toImportedGame(
  ref: ChessComGameRef,
  url: string,
  entry: Record<string, unknown>,
): Step<ImportedGame> {
  const pgn = entry['pgn'];
  const white = toPlayer(entry['white']);
  const black = toPlayer(entry['black']);
  if (typeof pgn !== 'string' || pgn.trim() === '' || !white || !black) {
    return fail('UPSTREAM_ERROR');
  }
  if (entry['rules'] !== 'chess') return fail('UNSUPPORTED_VARIANT');

  const result = readPgnResult(pgn);
  if (!result) return fail('GAME_NOT_FINISHED');

  const timeControl = entry['time_control'];
  const endTime = entry['end_time'];
  return {
    ok: true,
    value: {
      gameId: ref.gameId,
      gameType: ref.gameType,
      source: 'chess.com',
      url,
      white,
      black,
      result,
      timeControl: typeof timeControl === 'string' ? timeControl : null,
      endTime: typeof endTime === 'number' ? endTime : null,
      pgn,
    },
  };
}

function toPlayer(value: unknown): Player | null {
  const player = asRecord(value);
  const username = player?.['username'];
  const rating = player?.['rating'];
  if (typeof username !== 'string' || username === '') return null;
  return { username, rating: typeof rating === 'number' ? rating : null };
}

const PGN_RESULT = /^\[Result "(1-0|0-1|1\/2-1\/2)"\]\s*$/m;

function readPgnResult(pgn: string): GameResult | null {
  const value = PGN_RESULT.exec(pgn)?.[1];
  return value === '1-0' || value === '0-1' || value === '1/2-1/2' ? value : null;
}

function canonicalGameUrl(gameType: GameType, gameId: string): string {
  return `${CHESS_COM_ORIGINS.web}/game/${gameType}/${gameId}`;
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function getJson(
  url: string,
  options: ChessComClientOptions,
  statusCodes: Partial<Record<number, ImportErrorCode>>,
): Promise<Step<unknown>> {
  try {
    const response = await options.fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': options.userAgent },
      // Never follow redirects: a 3xx is reported as an upstream error.
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs),
    });

    if (!response.ok) {
      if (response.status === 429) return fail('UPSTREAM_RATE_LIMITED');
      return fail(statusCodes[response.status] ?? 'UPSTREAM_ERROR');
    }
    // The body is read under the same timeout signal as the request.
    return { ok: true, value: await response.json() };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      return fail('UPSTREAM_TIMEOUT');
    }
    // Network failures and malformed JSON both mean the upstream is unusable.
    return fail('UPSTREAM_ERROR');
  }
}
