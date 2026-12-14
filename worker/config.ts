/** Tunable limits for the game import API. */
export const IMPORT_CONFIG = {
  /** Maximum accepted length of a pasted game URL. */
  maxUrlLength: 512,
  /** Maximum accepted size of the POST /api/import body, in bytes. */
  maxRequestBodyBytes: 2048,
  /** Timeout for each upstream request, in milliseconds. */
  upstreamTimeoutMs: 8000,
  /**
   * Generic identifier sent to Chess.com. Deliberately contains no personal
   * contact information (project decision, see docs/phase-1-technical-feasibility.md).
   */
  userAgent: 'chess-analyzer/0.1',
} as const;

/** Trusted upstream origins. Requests are only ever built from these. */
export const CHESS_COM_ORIGINS = {
  web: 'https://www.chess.com',
  api: 'https://api.chess.com',
} as const;
