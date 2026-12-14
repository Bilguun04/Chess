import { useEffect, useState, type ReactNode } from 'react';
import { AnalysisProgress } from '../components/analysis/AnalysisProgress.tsx';
import { EvaluationGraph } from '../components/analysis/EvaluationGraph.tsx';
import { GameSummary } from '../components/analysis/GameSummary.tsx';
import { MoveClassification } from '../components/analysis/MoveClassification.tsx';
import { ChessBoard } from '../components/chess/ChessBoard.tsx';
import { EvaluationBar } from '../components/chess/EvaluationBar.tsx';
import { MoveHistory } from '../components/chess/MoveHistory.tsx';
import { MoveNavigation } from '../components/chess/MoveNavigation.tsx';
import { PlayerBar } from '../components/chess/PlayerBar.tsx';
import { defaultPreset, useAnalysis, type AnalysisEngine } from '../hooks/useAnalysis.ts';
import { useChessGame, type ChessGameNavigation } from '../hooks/useChessGame.ts';
import type { ParsedGame } from '../types/chess.ts';

interface AnalysisProps {
  game: ParsedGame;
  onNewGame: () => void;
  /** For tests: replaces the Stockfish Web Worker. */
  createEngine?: () => AnalysisEngine;
}

function Card({
  title,
  children,
  className = '',
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={`rounded-lg border border-stone-200 bg-white p-3 shadow-sm ${className}`}
    >
      {title && <h2 className="mb-2 text-sm font-semibold text-stone-600">{title}</h2>}
      {children}
    </section>
  );
}

export function Analysis({ game, onNewGame, createEngine }: AnalysisProps) {
  const navigation = useChessGame(game);
  const engine = useAnalysis(game, createEngine);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [initialPreset] = useState(defaultPreset);
  const { start } = engine;

  // Start analyzing as soon as the game is shown; the user can cancel or change depth.
  useEffect(() => {
    start(initialPreset);
  }, [start, initialPreset]);

  useKeyboardNavigation(navigation);

  const { ply, fen, lastMove } = navigation;
  const analysis = engine.analysis;
  const review = analysis && ply > 0 ? (analysis.moves[ply - 1] ?? null) : null;
  const nextReview = analysis?.moves[ply] ?? null;
  const score = analysis?.positions[ply] ?? null;

  const top = orientation === 'white' ? 'b' : 'w';
  const bottom = orientation === 'white' ? 'w' : 'b';
  const playerBar = (color: 'w' | 'b') => (
    <PlayerBar
      player={color === 'w' ? game.white : game.black}
      color={color}
      accuracy={analysis ? analysis.accuracy[color === 'w' ? 'white' : 'black'] : null}
    />
  );

  return (
    <div className="mx-auto max-w-6xl px-3 pb-8 sm:px-4 wide:px-6">
      <header className="flex items-center justify-between gap-3 py-3">
        <h1 className="text-lg font-bold tracking-tight">Chess Analyzer</h1>
        <button
          type="button"
          onClick={onNewGame}
          className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
        >
          New game
        </button>
      </header>

      {/*
        Phones: one column, ordered board → current move → progress → graph → moves → summary.
        Desktop: the board on the left, the review panel (graph included) on the right. The column
        wrappers use `display: contents` on small screens so their children can be reordered.
      */}
      <div className="flex flex-col gap-3 wide:grid wide:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] wide:items-start wide:gap-5">
        <div className="contents wide:flex wide:flex-col wide:gap-3">
          <div className="order-1 mx-auto w-full max-w-[max(15rem,calc(100dvh-11rem))] wide:order-none">
            {playerBar(top)}
            <div className="flex items-stretch gap-1.5 sm:gap-2">
              <EvaluationBar score={score} orientation={orientation} />
              <div className="min-w-0 flex-1">
                <ChessBoard
                  fen={fen}
                  orientation={orientation}
                  lastMove={lastMove}
                  lastMoveClassification={review?.classification ?? null}
                  bestMove={nextReview?.bestMove ?? null}
                />
              </div>
            </div>
            {playerBar(bottom)}
            <div className="mt-2">
              <MoveNavigation
                ply={ply}
                lastPly={navigation.lastPly}
                onFirst={navigation.first}
                onPrevious={navigation.previous}
                onNext={navigation.next}
                onLast={navigation.last}
                onFlip={() => {
                  setOrientation((current) => (current === 'white' ? 'black' : 'white'));
                }}
              />
            </div>
          </div>
        </div>

        <div className="contents wide:flex wide:flex-col wide:gap-3">
          <Card className="order-3 wide:order-none">
            <AnalysisProgress
              status={engine.status}
              progress={engine.progress}
              preset={engine.preset ?? initialPreset}
              error={engine.error}
              onStart={start}
              onCancel={engine.cancel}
            />
          </Card>

          <Card className="order-2 wide:order-none">
            <MoveClassification
              move={lastMove}
              review={review}
              nextReview={nextReview}
              score={score}
              fen={fen}
            />
          </Card>

          {analysis && (
            <div className="order-4 wide:order-none">
              <EvaluationGraph analysis={analysis} ply={ply} onSelect={navigation.goTo} />
            </div>
          )}

          <Card title="Moves" className="order-5 wide:order-none">
            <MoveHistory
              moves={game.moves}
              review={analysis?.moves ?? null}
              ply={ply}
              onSelect={navigation.goTo}
            />
          </Card>

          {analysis && (
            <Card title="Summary" className="order-6 wide:order-none">
              <GameSummary analysis={analysis} white={game.white} black={game.black} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/** Arrow keys, Home and End move through the game, except while typing in a form field. */
function useKeyboardNavigation({ first, previous, next, last }: ChessGameNavigation) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }
      const actions: Partial<Record<string, () => void>> = {
        ArrowLeft: previous,
        ArrowRight: next,
        Home: first,
        End: last,
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [first, previous, next, last]);
}
