import { expect, test } from './fixtures.ts';

// Server behavior does not depend on the browser: run these once.
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    `server checks run once (not in ${browserName})`,
  );
});

test('pages are served with security headers', async ({ request }) => {
  const response = await request.get('/');
  const headers = response.headers();

  expect(response.status()).toBe(200);
  const csp = headers['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(csp).toContain("connect-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
});

test('the engine is served as WebAssembly with long-lived caching', async ({ request }) => {
  const response = await request.get('/stockfish/stockfish-19-lite-single.wasm');

  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('application/wasm');
  expect(response.headers()['cache-control']).toContain('max-age=604800');
});

test('the import API refuses URLs other than Chess.com games', async ({ request }) => {
  for (const url of [
    'http://169.254.169.254/latest/meta-data/',
    'https://www.chess.com.evil.example/game/live/1',
    'https://www.chess.com/member/someone',
    'file:///etc/passwd',
  ]) {
    const response = await request.post('/api/import', { data: { url } });
    expect(response.status(), url).toBe(400);
    expect(((await response.json()) as { error: { code: string } }).error.code, url).toBe(
      'INVALID_URL',
    );
  }
});

test('client-side routes fall back to the app', async ({ request }) => {
  const response = await request.get('/some/unknown/path');

  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('text/html');
});

test('third-party license notices are published', async ({ request }) => {
  const response = await request.get('/third-party-notices.txt');
  const text = await response.text();

  expect(response.status()).toBe(200);
  expect(text).toContain('Stockfish');
  expect(text).toContain('Cburnett');
  expect(text).toContain('chess.js');
});
