import {
  GAME_URL,
  expect,
  importedGame,
  mockImport,
  openPgn,
  readPgn,
  test,
  waitForReview,
} from './fixtures.ts';

const currentMove = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Current move' });

test('imports a game by link, shows progress, can cancel, and completes a review', async ({
  page,
}) => {
  await mockImport(page, 200, importedGame(readPgn('kasparov-topalov-1999.pgn')));
  await page.goto('/');

  await page.getByLabel('Chess.com game link').fill(GAME_URL);
  await page.getByRole('button', { name: 'Analyze', exact: true }).click();

  // The board and players appear at once; the analysis starts by itself.
  await expect(page.getByRole('img', { name: /chess board/i })).toBeVisible();
  await expect(page.getByText('Garry Kasparov').first()).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Analysis progress' })).toBeVisible();
  await expect(page.getByText(/\d+\/88 positions/)).toBeVisible();

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Analysis cancelled.')).toBeVisible();

  // Restart at Quick depth so the whole game finishes quickly on every device.
  await page.getByLabel('Depth').selectOption('quick');
  await page.getByRole('button', { name: 'Analyze', exact: true }).click();
  await waitForReview(page);

  const summary = page.getByRole('region', { name: 'Summary' });
  const accuracyRow = summary.getByRole('row', { name: /Accuracy/ });
  await expect(accuracyRow).toContainText(/\d+\.\d\s*\d+\.\d/);
  await expect(page.getByRole('img', { name: /evaluation graph/i })).toBeVisible();

  // Every move now carries its classification.
  const rxd4 = page.getByRole('button', {
    name: /^24\. Rxd4, (Brilliant|Great|Best|Excellent|Good|Inaccuracy|Mistake|Blunder)$/,
  });
  await rxd4.click();
  await expect(currentMove(page)).toContainText('24. Rxd4');
  await expect(currentMove(page)).toContainText(
    /Brilliant|Great|Best|Excellent|Good|Inaccuracy|Mistake|Blunder/,
  );
  await expect(currentMove(page)).toContainText('Engine:');

  await page.keyboard.press('ArrowRight');
  await expect(currentMove(page)).toContainText('24... cxd4');
});

test('reviews a pasted PGN through to checkmate', async ({ page }) => {
  await openPgn(page, readPgn('checkmate.pgn'));
  await waitForReview(page);

  await page.getByRole('button', { name: 'Last move' }).click();
  await expect(currentMove(page)).toContainText('4. Qxf7#');
  await expect(page.getByRole('meter', { name: 'Evaluation' })).toHaveAttribute(
    'aria-valuetext',
    /^1-0/,
  );
  await expect(page.getByRole('button', { name: 'Next move' })).toBeDisabled();
});

test('navigates with buttons, the move list and the keyboard', async ({ page }) => {
  await openPgn(page, readPgn('checkmate.pgn'));

  await expect(currentMove(page)).toContainText('Starting position');
  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(currentMove(page)).toContainText('1. e4');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(currentMove(page)).toContainText('2. Qh5');

  await page.getByRole('button', { name: /^3\.\.\. Nf6/ }).click();
  await expect(currentMove(page)).toContainText('3... Nf6');

  await page.keyboard.press('Home');
  await expect(currentMove(page)).toContainText('Starting position');
  await page.keyboard.press('End');
  await expect(currentMove(page)).toContainText('4. Qxf7#');

  await page.getByRole('button', { name: 'Flip board' }).click();
  await expect(page.getByText('WhitePlayer').first()).toBeVisible();
});

test("the browser's Back button returns to the landing page", async ({ page }) => {
  await openPgn(page, readPgn('checkmate.pgn'));

  await page.goBack();

  await expect(page.getByLabel('Chess.com game link')).toBeVisible();
});

test.describe('import failures', () => {
  test('shows why a game could not be imported, and the PGN fallback still works', async ({
    page,
  }) => {
    const message = 'That game was not found. Check the link, or paste the PGN instead.';
    await mockImport(page, 404, { error: { code: 'GAME_NOT_FOUND', message } });
    await page.goto('/');

    await page.getByLabel('Chess.com game link').fill(GAME_URL);
    await page.getByRole('button', { name: 'Analyze', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(message);

    await page.getByRole('button', { name: /paste a pgn/i }).click();
    await page.getByLabel('PGN').fill(readPgn('checkmate.pgn'));
    await page.getByRole('button', { name: 'Analyze PGN' }).click();
    await expect(page.getByRole('img', { name: /chess board/i })).toBeVisible();
  });

  test('reports a rate-limited import', async ({ page }) => {
    const message = 'Chess.com is limiting requests right now. Try again in a minute.';
    await mockImport(page, 429, { error: { code: 'UPSTREAM_RATE_LIMITED', message } });
    await page.goto('/');

    await page.getByLabel('Chess.com game link').fill(GAME_URL);
    await page.getByRole('button', { name: 'Analyze', exact: true }).click();

    await expect(page.getByRole('alert')).toHaveText(message);
  });

  test('rejects an unfinished game pasted as PGN', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /paste a pgn/i }).click();
    await page.getByLabel('PGN').fill(readPgn('unfinished.pgn'));
    await page.getByRole('button', { name: 'Analyze PGN' }).click();

    await expect(page.getByRole('alert')).toContainText(/only completed games/i);
  });
});
