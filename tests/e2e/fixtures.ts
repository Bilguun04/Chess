import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';
import type { ImportedGame } from '../../src/types/chess.ts';

export { expect };

const EXPECTED_HTTP_ERROR = /^Failed to load resource: the server responded with a status of 4\d\d/;

/**
 * Every test fails if the page logs an error or throws. Content-Security-Policy
 * violations are reported as console errors, so they fail tests too.
 */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        // Browsers log every 4xx/5xx response; tests that mock a failing import expect them.
        if (message.type() === 'error' && !EXPECTED_HTTP_ERROR.test(message.text())) {
          errors.push(message.text());
        }
      });
      page.on('pageerror', (error) => {
        errors.push(error.message);
      });
      await use(errors);
      expect(errors, 'console errors and uncaught exceptions').toEqual([]);
    },
    { auto: true },
  ],
});

export function readPgn(name: string): string {
  return readFileSync(join(process.cwd(), 'tests', 'fixtures', 'pgn', name), 'utf8');
}

export const GAME_URL = 'https://www.chess.com/game/live/100000000001';

export function importedGame(pgn: string): ImportedGame {
  return {
    gameId: '100000000001',
    gameType: 'live',
    source: 'chess.com',
    url: GAME_URL,
    white: { username: 'WhitePlayer', rating: 1500 },
    black: { username: 'BlackPlayer', rating: 1480 },
    result: '1-0',
    timeControl: '600',
    endTime: 1797196819,
    pgn,
  };
}

/** Mocks this app's import API, so no test reaches Chess.com. */
export async function mockImport(page: Page, status: number, body: unknown): Promise<void> {
  await page.route('**/api/import', (route) => route.fulfill({ status, json: body }));
}

/** Pastes a PGN on the landing page and opens it. */
export async function openPgn(page: Page, pgn: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /paste a pgn/i }).click();
  await page.getByLabel('PGN').fill(pgn);
  await page.getByRole('button', { name: 'Analyze PGN' }).click();
  await expect(page.getByRole('img', { name: /chess board/i })).toBeVisible();
}

/** Waits for the analysis to finish: the summary appears only then. */
export async function waitForReview(page: Page, timeout = 90_000): Promise<void> {
  await expect(page.getByRole('region', { name: 'Summary' })).toBeVisible({ timeout });
}
