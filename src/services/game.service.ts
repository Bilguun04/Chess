import type { ImportErrorCode, ImportRequest } from '../types/api.ts';
import type { ImportedGame, Player } from '../types/chess.ts';
import { asRecord } from '../utils/guards.ts';

export type ClientImportErrorCode =
  ImportErrorCode | 'NETWORK_ERROR' | 'UNEXPECTED_RESPONSE' | 'ABORTED';

export interface ClientImportError {
  code: ClientImportErrorCode;
  message: string;
}

export type ImportGameResult =
  { ok: true; game: ImportedGame } | { ok: false; error: ClientImportError };

export interface ImportGameOptions {
  fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  signal?: AbortSignal;
}

const IMPORT_ENDPOINT = '/api/import';

const SERVER_CODES: ReadonlySet<string> = new Set<ImportErrorCode>([
  'INVALID_REQUEST',
  'PAYLOAD_TOO_LARGE',
  'INVALID_URL',
  'GAME_NOT_FOUND',
  'GAME_NOT_FINISHED',
  'GAME_NOT_AVAILABLE_YET',
  'UNSUPPORTED_VARIANT',
  'UPSTREAM_RATE_LIMITED',
  'UPSTREAM_TIMEOUT',
  'UPSTREAM_ERROR',
]);

const CLIENT_MESSAGES = {
  NETWORK_ERROR: 'Could not reach the server. Check your connection and try again.',
  UNEXPECTED_RESPONSE:
    'Something went wrong while importing the game. Try again, or paste the PGN.',
  ABORTED: 'Import cancelled.',
} as const;

function clientError(code: keyof typeof CLIENT_MESSAGES): ImportGameResult {
  return { ok: false, error: { code, message: CLIENT_MESSAGES[code] } };
}

/** Imports a completed Chess.com game through the app's own API. */
export async function importGameFromUrl(
  url: string,
  options: ImportGameOptions = {},
): Promise<ImportGameResult> {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const body: ImportRequest = { url };

  let response: Response;
  let payload: unknown;
  try {
    response = await doFetch(IMPORT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    payload = await response.json().catch(() => undefined);
  } catch {
    return clientError(options.signal?.aborted ? 'ABORTED' : 'NETWORK_ERROR');
  }

  if (response.ok) {
    return isImportedGame(payload)
      ? { ok: true, game: payload }
      : clientError('UNEXPECTED_RESPONSE');
  }

  const error = readApiError(payload);
  return error ? { ok: false, error } : clientError('UNEXPECTED_RESPONSE');
}

function readApiError(payload: unknown): ClientImportError | null {
  const error = asRecord(asRecord(payload)?.['error']);
  const code = error?.['code'];
  const message = error?.['message'];
  if (typeof code !== 'string' || !SERVER_CODES.has(code) || typeof message !== 'string') {
    return null;
  }
  return { code: code as ImportErrorCode, message };
}

function isImportedGame(value: unknown): value is ImportedGame {
  const game = asRecord(value);
  return (
    game !== null &&
    typeof game['gameId'] === 'string' &&
    (game['gameType'] === 'live' || game['gameType'] === 'daily') &&
    game['source'] === 'chess.com' &&
    typeof game['url'] === 'string' &&
    isPlayer(game['white']) &&
    isPlayer(game['black']) &&
    (game['result'] === '1-0' || game['result'] === '0-1' || game['result'] === '1/2-1/2') &&
    (typeof game['timeControl'] === 'string' || game['timeControl'] === null) &&
    (typeof game['endTime'] === 'number' || game['endTime'] === null) &&
    typeof game['pgn'] === 'string'
  );
}

function isPlayer(value: unknown): value is Player {
  const player = asRecord(value);
  return (
    player !== null &&
    typeof player['username'] === 'string' &&
    (typeof player['rating'] === 'number' || player['rating'] === null)
  );
}
