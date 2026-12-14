import type { GameType } from '../src/types/chess.ts';
import type { ImportRequest } from '../src/types/api.ts';
import { IMPORT_CONFIG } from './config.ts';

export interface ChessComGameRef {
  gameType: GameType;
  gameId: string;
}

const ALLOWED_HOSTS: ReadonlySet<string> = new Set(['chess.com', 'www.chess.com']);

/** Positive integer without a leading zero, at most 15 digits. */
const GAME_ID = '([1-9][0-9]{0,14})';

/**
 * The only path shapes accepted, each verified against chess.com on 2026-12-13:
 *   /game/{live|daily}/{id}            current game page
 *   /analysis/game/{live|daily}/{id}   analysis / review page
 *   /{live|daily}/game/{id}            legacy game page
 * `/game/{id}` is rejected: it does not say whether the ID is live or daily.
 */
const PATH_PATTERNS: readonly RegExp[] = [
  new RegExp(`^/(?:analysis/)?game/(?<type>live|daily)/${GAME_ID}/?$`),
  new RegExp(`^/(?<type>live|daily)/game/${GAME_ID}/?$`),
];

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Validates a user-supplied Chess.com game URL and extracts the game reference.
 * The URL itself is never fetched; only the extracted numeric ID is used to build
 * upstream requests against fixed, trusted origins.
 */
export function parseChessComGameUrl(input: unknown): ChessComGameRef | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > IMPORT_CONFIG.maxUrlLength) return null;

  // Allow pasting without a scheme ("www.chess.com/game/live/1"), but no other scheme than https.
  const candidate = SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') return null;
  if (url.username !== '' || url.password !== '' || url.port !== '') return null;
  if (!ALLOWED_HOSTS.has(url.hostname)) return null;

  for (const pattern of PATH_PATTERNS) {
    const match = pattern.exec(url.pathname);
    const type = match?.groups?.['type'];
    const id = match?.[2];
    if ((type === 'live' || type === 'daily') && id !== undefined) {
      return { gameType: type, gameId: id };
    }
  }
  return null;
}

/** Validates the JSON body of POST /api/import. */
export function parseImportRequest(body: unknown): ImportRequest | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const url: unknown = (body as Record<string, unknown>)['url'];
  return typeof url === 'string' ? { url } : null;
}

/**
 * Usernames come from an upstream response and are placed in an upstream URL path,
 * so they are restricted to the characters Chess.com allows (letters, digits, _ and -).
 */
export function isValidChessComUsername(name: string): boolean {
  return /^[A-Za-z0-9_-]{1,50}$/.test(name);
}
