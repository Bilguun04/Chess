import { describe, expect, it } from 'vitest';
import app from '../../worker/index.ts';

describe('API worker', () => {
  it('GET /api/health returns ok', async () => {
    const response = await app.request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('returns a JSON 404 for unknown API routes', async () => {
    const response = await app.request('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });
});
