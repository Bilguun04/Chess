import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../src/App.tsx';

describe('App', () => {
  it('shows the application name and the free, no-registration statement', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Chess Analyzer' })).toBeInTheDocument();
    expect(screen.getByText(/no account or registration required/i)).toBeInTheDocument();
  });
});
