import { Hono } from 'hono';
import { createGamesRoutes, type GamesRouteDeps } from './routes/games.ts';

export type AppDeps = GamesRouteDeps;

/** Builds the API. Dependencies are injected so tests never reach the network. */
export function createApp(deps: AppDeps) {
  const app = new Hono().basePath('/api');

  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.route('/', createGamesRoutes(deps));

  app.notFound((c) => c.json({ error: 'Not found' }, 404));

  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
