import type { Page } from '@playwright/test';
import { expect, openPgn, readPgn, test } from './fixtures.ts';

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('the landing page fits the screen', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Analyze', exact: true })).toBeInViewport();
  await expectNoHorizontalScroll(page);
});

test('the board and its controls fit the screen without scrolling', async ({ page }) => {
  await openPgn(page, readPgn('checkmate.pgn'));
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');

  const board = await page.getByRole('img', { name: /chess board/i }).boundingBox();
  expect(board).not.toBeNull();
  if (!board) return;
  expect(board.x).toBeGreaterThanOrEqual(0);
  expect(board.x + board.width).toBeLessThanOrEqual(viewport.width);
  expect(board.y + board.height).toBeLessThanOrEqual(viewport.height);
  // Square, and never smaller than a usable size.
  expect(Math.abs(board.width - board.height)).toBeLessThan(2);
  expect(board.width).toBeGreaterThanOrEqual(240);

  await expect(page.getByRole('button', { name: 'Next move' })).toBeInViewport();
  await expect(page.getByRole('meter', { name: 'Evaluation' })).toBeInViewport();
  await expectNoHorizontalScroll(page);
});

test('navigation buttons are large enough to tap', async ({ page }) => {
  await openPgn(page, readPgn('checkmate.pgn'));

  for (const name of ['Flip board', 'First move', 'Previous move', 'Next move', 'Last move']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box?.height, name).toBeGreaterThanOrEqual(44);
    expect(box?.width, name).toBeGreaterThanOrEqual(44);
  }
});
