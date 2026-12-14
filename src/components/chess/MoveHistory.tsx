import { useEffect, useRef } from 'react';
import type { MoveAnalysis } from '../../types/analysis.ts';
import type { ChessMove } from '../../types/chess.ts';
import { CLASSIFICATION_META } from '../analysis/classification-meta.ts';

interface MoveHistoryProps {
  moves: ChessMove[];
  /** Per-move review, once the analysis is complete. */
  review: MoveAnalysis[] | null;
  /** Currently displayed ply (0 = start position). */
  ply: number;
  onSelect: (ply: number) => void;
}

interface MoveRow {
  moveNumber: number;
  white: ChessMove | null;
  black: ChessMove | null;
}

/** Groups plies into numbered rows; a game may start with Black to move. */
function toRows(moves: ChessMove[]): MoveRow[] {
  const rows: MoveRow[] = [];
  for (const move of moves) {
    const row = rows.at(-1);
    if (move.color === 'w' || !row || row.moveNumber !== move.moveNumber) {
      rows.push({
        moveNumber: move.moveNumber,
        white: move.color === 'w' ? move : null,
        black: move.color === 'b' ? move : null,
      });
    } else {
      row.black = move;
    }
  }
  return rows;
}

export function MoveHistory({ moves, review, ply, onSelect }: MoveHistoryProps) {
  const listRef = useRef<HTMLOListElement>(null);

  // Keep the current move visible by scrolling the list only (never the page).
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !current) return;
    // The list is positioned, so offsetTop is measured from its top.
    const top = current.offsetTop;
    if (top < list.scrollTop || top + current.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight / 2;
    }
  }, [ply]);

  const renderMove = (move: ChessMove | null) => {
    if (!move) return <span />;
    const classification = review?.[move.ply - 1]?.classification;
    const meta = classification ? CLASSIFICATION_META[classification] : null;
    const isCurrent = move.ply === ply;
    return (
      <button
        type="button"
        aria-current={isCurrent}
        aria-label={`${String(move.moveNumber)}${move.color === 'w' ? '.' : '...'} ${move.san}${
          meta ? `, ${meta.label}` : ''
        }`}
        onClick={() => {
          onSelect(move.ply);
        }}
        className={`flex w-full items-center justify-between gap-1 rounded px-2 py-1 text-left font-mono text-sm ${
          isCurrent ? 'bg-stone-800 text-white' : 'hover:bg-stone-100'
        }`}
      >
        <span>{move.san}</span>
        {meta && (
          <span
            aria-hidden="true"
            className={`text-xs font-bold ${isCurrent ? 'text-white' : meta.text}`}
          >
            {meta.symbol}
          </span>
        )}
      </button>
    );
  };

  return (
    <ol
      ref={listRef}
      aria-label="Moves"
      className="relative max-h-56 overflow-y-auto overscroll-contain wide:max-h-72"
    >
      {toRows(moves).map((row) => (
        <li
          key={row.moveNumber}
          className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1 odd:bg-stone-50"
        >
          <span className="pl-2 font-mono text-xs text-stone-500">{row.moveNumber}.</span>
          {renderMove(row.white)}
          {renderMove(row.black)}
        </li>
      ))}
    </ol>
  );
}
