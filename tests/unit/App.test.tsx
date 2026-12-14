import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../../src/App.tsx';
import { readFixture } from '../helpers/games.ts';

describe('App', () => {
  it('shows the landing page first', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Chess Analyzer' })).toBeInTheDocument();
    expect(screen.getByText(/no account or registration required/i)).toBeInTheDocument();
  });

  it('opens a pasted game and returns to the landing page', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /paste a pgn/i }));
    await user.click(screen.getByLabelText('PGN'));
    await user.paste(readFixture('checkmate.pgn'));
    await user.click(screen.getByRole('button', { name: 'Analyze PGN' }));

    expect(await screen.findByRole('img', { name: /chess board/i })).toBeInTheDocument();
    // jsdom has no Web Worker, so the real engine reports that it could not start.
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not start/i);

    await user.click(screen.getByRole('button', { name: 'New game' }));
    expect(await screen.findByLabelText('Chess.com game link')).toBeInTheDocument();
  });
});
