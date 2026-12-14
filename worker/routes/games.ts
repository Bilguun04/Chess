import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ImportErrorCode, ImportErrorResponse } from '../../src/types/api.ts';
import { IMPORT_CONFIG } from '../config.ts';
import { importChessComGame, importError, type FetchLike } from '../services/chesscom.ts';
import { parseChessComGameUrl, parseImportRequest } from '../validation.ts';

export interface GamesRouteDeps {
  fetch: FetchLike;
}

const HTTP_STATUS: Record<ImportErrorCode, ContentfulStatusCode> = {
  INVALID_REQUEST: 400,
  INVALID_URL: 400,
  PAYLOAD_TOO_LARGE: 413,
  GAME_NOT_FOUND: 404,
  GAME_NOT_AVAILABLE_YET: 404,
  GAME_NOT_FINISHED: 422,
  UNSUPPORTED_VARIANT: 422,
  // Chess.com limited us, not the client: report the service as temporarily unavailable.
  UPSTREAM_RATE_LIMITED: 503,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
};

function errorBody(code: ImportErrorCode): ImportErrorResponse {
  return { error: importError(code) };
}

export function createGamesRoutes(deps: GamesRouteDeps) {
  const routes = new Hono();

  routes.post(
    '/import',
    bodyLimit({
      maxSize: IMPORT_CONFIG.maxRequestBodyBytes,
      onError: (c) => c.json(errorBody('PAYLOAD_TOO_LARGE'), 413),
    }),
    async (c) => {
      c.header('Cache-Control', 'no-store');

      const contentType = c.req.header('Content-Type') ?? '';
      if (!/^application\/json\b/i.test(contentType)) {
        return c.json(errorBody('INVALID_REQUEST'), 415);
      }

      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json(errorBody('INVALID_REQUEST'), 400);
      }

      const request = parseImportRequest(body);
      if (!request) return c.json(errorBody('INVALID_REQUEST'), 400);

      const ref = parseChessComGameUrl(request.url);
      if (!ref) return c.json(errorBody('INVALID_URL'), 400);

      const outcome = await importChessComGame(ref, {
        fetch: deps.fetch,
        timeoutMs: IMPORT_CONFIG.upstreamTimeoutMs,
        userAgent: IMPORT_CONFIG.userAgent,
      });

      if (!outcome.ok) {
        return c.json({ error: outcome.error }, HTTP_STATUS[outcome.error.code]);
      }
      return c.json(outcome.game, 200);
    },
  );

  return routes;
}
