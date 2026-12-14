import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Home } from './pages/Home.tsx';
import type { ParsedGame } from './types/chess.ts';

const ANALYSIS_STATE = 'analysis';

// The board, chart and engine code load only once a game is opened, keeping the
// landing page small.
const Analysis = lazy(() =>
  import('./pages/Analysis.tsx').then((module) => ({ default: module.Analysis })),
);

/**
 * Two views, no router: the landing page and the analysis of one game. Opening a game
 * adds a history entry, so the browser's Back button returns to the landing page.
 * The game itself lives only in memory; nothing is stored.
 */
export default function App() {
  const [game, setGame] = useState<ParsedGame | null>(null);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (event.state !== ANALYSIS_STATE) setGame(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const openGame = useCallback((parsed: ParsedGame) => {
    window.history.pushState(ANALYSIS_STATE, '');
    window.scrollTo(0, 0);
    setGame(parsed);
  }, []);

  const closeGame = useCallback(() => {
    if (window.history.state === ANALYSIS_STATE) {
      window.history.back();
    } else {
      setGame(null);
    }
  }, []);

  if (!game) return <Home onGame={openGame} />;
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6 text-center text-stone-600">
          Loading the board…
        </p>
      }
    >
      <Analysis key={game.finalFen + String(game.moves.length)} game={game} onNewGame={closeGame} />
    </Suspense>
  );
}
