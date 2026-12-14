import { useMemo, useState } from 'react';
import { Chessboard, type Arrow } from 'react-chessboard';
import type { MoveClassification } from '../../types/analysis.ts';
import type { ChessMove } from '../../types/chess.ts';
import { uciSquares } from '../../utils/format.ts';
import { CLASSIFICATION_META } from '../analysis/classification-meta.ts';

interface ChessBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  /** The move that led to this position, highlighted on the board. */
  lastMove: ChessMove | null;
  lastMoveClassification: MoveClassification | null;
  /** Engine's recommended move in this position (UCI), drawn as an arrow. */
  bestMove: string | null;
}

const LIGHT_SQUARE = '#e9e4d8';
const DARK_SQUARE = '#7d8f86';
const LAST_MOVE = 'rgba(250, 204, 21, 0.45)';
const BEST_MOVE_ARROW = 'rgba(8, 145, 178, 0.85)';

/** Honors the operating system's "reduce motion" setting. */
function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Read-only board for reviewing a game. Pieces cannot be dragged. */
export function ChessBoard({
  fen,
  orientation,
  lastMove,
  lastMoveClassification,
  bestMove,
}: ChessBoardProps) {
  const [reduceMotion] = useState(prefersReducedMotion);
  const squareStyles = useMemo(() => {
    if (!lastMove) return {};
    const { from, to } = uciSquares(lastMove.uci);
    const target = lastMoveClassification
      ? `${CLASSIFICATION_META[lastMoveClassification].hex}66`
      : LAST_MOVE;
    return {
      [from]: { backgroundColor: LAST_MOVE },
      [to]: { backgroundColor: target },
    };
  }, [lastMove, lastMoveClassification]);

  const arrows = useMemo<Arrow[]>(() => {
    if (!bestMove) return [];
    const { from, to } = uciSquares(bestMove);
    return [{ startSquare: from, endSquare: to, color: BEST_MOVE_ARROW }];
  }, [bestMove]);

  return (
    <div
      role="img"
      aria-label={`Chess board${lastMove ? ` after ${lastMove.san}` : ', starting position'}`}
      className="w-full overflow-hidden rounded-md shadow-sm"
    >
      {/*
        react-chessboard renders every piece as a draggable button, even with dragging
        off. The board is display-only, so it is inert: those controls do not take keyboard
        focus or clutter screen readers. The move list is the accessible way to navigate.
      */}
      <div inert>
        <Chessboard
          options={{
            id: 'review-board',
            position: fen,
            boardOrientation: orientation,
            allowDragging: false,
            allowDrawingArrows: false,
            arrows,
            squareStyles,
            lightSquareStyle: { backgroundColor: LIGHT_SQUARE },
            darkSquareStyle: { backgroundColor: DARK_SQUARE },
            animationDurationInMs: 150,
            showAnimations: !reduceMotion,
          }}
        />
      </div>
    </div>
  );
}
