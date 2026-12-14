import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Home } from '../../../src/pages/Home.tsx';
import type { ImportedGame } from '../../../src/types/chess.ts';
import { LIVE_GAME_URL, SAMPLE_PGN, jsonResponse } from '../../fixtures/chesscom.ts';
import { readFixture } from '../../helpers/games.ts';

const GAME: ImportedGame = {
  gameId: '100000000001',
  gameType: 'live',
  source: 'chess.com',
  url: LIVE_GAME_URL,
  white: { username: 'AlphaPlayer', rating: 1500 },
  black: { username: 'beta_player', rating: 1480 },
  result: '1-0',
  timeControl: '600',
  endTime: 1797196819,
  pgn: SAMPLE_PGN,
};

function renderHome(response?: Response) {
  const onGame = vi.fn();
  const fetchStub = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
    response ? Promise.resolve(response) : Promise.reject(new TypeError('offline')),
  );
  render(<Home onGame={onGame} fetch={fetchStub} />);
  return { onGame, fetchStub, user: userEvent.setup() };
}

describe('Home page', () => {
  it('states that the review is free and needs no account', () => {
    renderHome();

    expect(screen.getByRole('heading', { level: 1, name: 'Chess Analyzer' })).toBeInTheDocument();
    expect(screen.getByText(/no account or registration required/i)).toBeInTheDocument();
  });

  it('imports a game from its link and opens it', async () => {
    const { user, onGame, fetchStub } = renderHome(jsonResponse(GAME));

    await user.type(screen.getByLabelText('Chess.com game link'), LIVE_GAME_URL);
    await user.click(screen.getByRole('button', { name: 'Analyze' }));

    expect(fetchStub).toHaveBeenCalledOnce();
    expect(onGame).toHaveBeenCalledOnce();
    const [game] = onGame.mock.calls[0] as [{ white: { username: string }; moves: unknown[] }];
    expect(game.white.username).toBe('AlphaPlayer');
    expect(game.moves.length).toBeGreaterThan(0);
  });

  it('asks for a link before calling the server', async () => {
    const { user, fetchStub, onGame } = renderHome();

    await user.click(screen.getByRole('button', { name: 'Analyze' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/paste a chess\.com game link/i);
    expect(screen.getByLabelText('Chess.com game link')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchStub).not.toHaveBeenCalled();
    expect(onGame).not.toHaveBeenCalled();
  });

  it("shows the server's error message", async () => {
    const error = { code: 'INVALID_URL', message: 'That is not a supported Chess.com game link.' };
    const { user, onGame } = renderHome(jsonResponse({ error }, 400));

    await user.type(screen.getByLabelText('Chess.com game link'), 'https://example.com/x');
    await user.click(screen.getByRole('button', { name: 'Analyze' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(error.message);
    expect(onGame).not.toHaveBeenCalled();
  });

  it('shows a network error', async () => {
    const { user } = renderHome();

    await user.type(screen.getByLabelText('Chess.com game link'), LIVE_GAME_URL);
    await user.click(screen.getByRole('button', { name: 'Analyze' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach the server/i);
  });

  it('analyzes a pasted PGN', async () => {
    const { user, onGame, fetchStub } = renderHome();

    await user.click(screen.getByRole('button', { name: /paste a pgn/i }));
    const textarea = screen.getByLabelText('PGN');
    await user.click(textarea);
    await user.paste(readFixture('checkmate.pgn'));
    await user.click(screen.getByRole('button', { name: 'Analyze PGN' }));

    expect(fetchStub).not.toHaveBeenCalled();
    expect(onGame).toHaveBeenCalledOnce();
  });

  it('rejects an invalid PGN', async () => {
    const { user, onGame } = renderHome();

    await user.click(screen.getByRole('button', { name: /paste a pgn/i }));
    await user.click(screen.getByLabelText('PGN'));
    await user.paste(readFixture('unfinished.pgn'));
    await user.click(screen.getByRole('button', { name: 'Analyze PGN' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/only completed games/i);
    expect(onGame).not.toHaveBeenCalled();
  });
});
