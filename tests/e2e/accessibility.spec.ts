import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openPgn, readPgn, test, waitForReview } from './fixtures.ts';

/** WCAG 2.1 A and AA rules. */
async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(', ')})`,
  );
  expect(summary).toEqual([]);
}

test('the landing page has no detectable accessibility violations', async ({ page }) => {
  await page.goto('/');
  await expectNoViolations(page);

  // With the PGN form open and a validation error shown.
  await page.getByRole('button', { name: /paste a pgn/i }).click();
  await page.getByRole('button', { name: 'Analyze PGN' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expectNoViolations(page);
});

test('the analysis page has no detectable accessibility violations', async ({ page }) => {
  await openPgn(page, readPgn('checkmate.pgn'));
  await waitForReview(page);
  await page.getByRole('button', { name: 'Next move' }).click();

  await expectNoViolations(page);
});

test('the landing page can be used with the keyboard alone', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Chess.com game link')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Analyze', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /paste a pgn/i })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('PGN')).toBeFocused();
});

test.describe('with reduced motion requested', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the analysis page still works', async ({ page }) => {
    await openPgn(page, readPgn('checkmate.pgn'));
    await page.getByRole('button', { name: 'Next move' }).click();

    await expect(page.getByRole('region', { name: 'Current move' })).toContainText('1. e4');
  });
});
