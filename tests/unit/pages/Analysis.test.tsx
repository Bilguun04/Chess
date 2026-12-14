import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Analysis } from '../../../src/pages/Analysis.tsx';
import { FakeEngine, type FakeEngineOptions } from '../../helpers/fake-engine.ts';
import { parsedFixture } from '../../helpers/games.ts';

const game = parsedFixture('checkmate.pgn');

function renderAnalysis(options: FakeEngineOptions = {}) {
  const onNewGame = vi.fn();
  const createEngine = () => new FakeEngine(options);
  render(<Analysis game={game} onNewGame={onNewGame} createEngine={createEngine} />);
  return { onNewGame, user: userEvent.setup() };
}

const currentMove = () => screen.getByRole('region', { name: 'Current move' });

describe('Analysis page', () => {
  it('shows the players, the board and the moves before the analysis finishes', () => {
    renderAnalysis({ hang: true });

    expect(screen.getAllByText('WhitePlayer').length).toBeGreaterThan(0);
    expect(screen.getAllByText('(1500)').length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: /chess board/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '4. Qxf7#' })).toBeInTheDocument();
    expect(within(currentMove()).getByText('Starting position')).toBeInTheDocument();
  });

  it('starts the analysis automatically and shows progress', () => {
    renderAnalysis({ hang: true });

    expect(screen.getByRole('progressbar', { name: 'Analysis progress' })).toBeInTheDocument();
    expect(screen.getByText(/0\/8 positions/)).toBeInTheDocument();
  });

  it('can cancel and restart the analysis', async () => {
    const { user } = renderAnalysis({ hang: true });

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByText('Analysis cancelled.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Depth'), 'deep');
    await user.click(screen.getByRole('button', { name: 'Analyze' }));
    expect(screen.getByText(/Deep, depth 20/)).toBeInTheDocument();
  });

  it('shows accuracy, classifications and the summary when done', async () => {
    renderAnalysis();

    const summary = await screen.findByRole('region', { name: 'Summary' });
    expect(within(summary).getByRole('rowheader', { name: 'Accuracy' })).toBeInTheDocument();
    expect(screen.getByText('White accuracy', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /evaluation graph/i })).toBeInTheDocument();
    // Each move in the list now carries its classification in its accessible name.
    expect(screen.getByRole('button', { name: /^1\. e4, \w+/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-analyze' })).toBeInTheDocument();
  });

  it('navigates with the buttons, the move list and the keyboard', async () => {
    const { user } = renderAnalysis({ hang: true });

    await user.click(screen.getByRole('button', { name: 'Next move' }));
    expect(within(currentMove()).getByText('1. e4')).toBeInTheDocument();

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(within(currentMove()).getByText('2. Qh5')).toBeInTheDocument();

    await user.keyboard('{End}');
    expect(within(currentMove()).getByText('4. Qxf7#')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next move' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: '2... Nc6' }));
    expect(within(currentMove()).getByText('2... Nc6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2... Nc6' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    await user.keyboard('{Home}');
    expect(within(currentMove()).getByText('Starting position')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous move' })).toBeDisabled();
  });

  it('shows the move verdict and the engine recommendation', async () => {
    const { user } = renderAnalysis();
    await screen.findByRole('region', { name: 'Summary' });

    await user.click(screen.getByRole('button', { name: 'Next move' }));

    // The fake engine always prefers the first legal move (a3), so 1. e4 loses nothing.
    const card = currentMove();
    expect(within(card).getByText('✓ Excellent')).toBeInTheDocument();
    expect(within(card).getByText("Just as good as the engine's choice, a3.")).toBeInTheDocument();
    expect(within(card).getByText('Engine:')).toBeInTheDocument();
  });

  it('flips the board', async () => {
    const { user } = renderAnalysis({ hang: true });
    const names = () =>
      screen.getAllByText(/^(WhitePlayer|BlackPlayer)$/).map((element) => element.textContent);

    expect(names().slice(0, 2)).toEqual(['BlackPlayer', 'WhitePlayer']);
    await user.click(screen.getByRole('button', { name: 'Flip board' }));
    expect(names().slice(0, 2)).toEqual(['WhitePlayer', 'BlackPlayer']);
  });

  it('reports engine failures', async () => {
    renderAnalysis({ failInit: true });

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not start/i);
    expect(screen.getByRole('button', { name: 'Analyze' })).toBeInTheDocument();
  });

  it('goes back to a new game', async () => {
    const { user, onNewGame } = renderAnalysis({ hang: true });

    await user.click(screen.getByRole('button', { name: 'New game' }));

    expect(onNewGame).toHaveBeenCalledOnce();
  });
});
