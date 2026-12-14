import type { ImportedGame } from './chess.ts';

/** Contract for POST /api/import, shared by the Worker and the browser client. */
export interface ImportRequest {
  url: string;
}

export type ImportErrorCode =
  | 'INVALID_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_URL'
  | 'GAME_NOT_FOUND'
  | 'GAME_NOT_FINISHED'
  | 'GAME_NOT_AVAILABLE_YET'
  | 'UNSUPPORTED_VARIANT'
  | 'UPSTREAM_RATE_LIMITED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR';

export interface ImportError {
  code: ImportErrorCode;
  message: string;
}

export interface ImportErrorResponse {
  error: ImportError;
}

export type ImportResponse = ImportedGame;
