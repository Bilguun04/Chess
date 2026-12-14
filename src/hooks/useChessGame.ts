import { useCallback, useMemo, useState } from 'react';
import type { ChessMove, ParsedGame } from '../types/chess.ts';

export interface ChessGameNavigation {
  /** 0 is the start position; n is the position after ply n. */
  ply: number;
  /** Number of plies in the game. */
  lastPly: number;
  fen: string;
  /** The move that led to the displayed position, or null at the start. */
  lastMove: ChessMove | null;
  goTo: (ply: number) => void;
  first: () => void;
  previous: () => void;
  next: () => void;
  last: () => void;
}

/** Move navigation over a parsed game. Positions come from the parser; nothing is recomputed. */
export function useChessGame(game: ParsedGame): ChessGameNavigation {
  const lastPly = game.moves.length;
  const [ply, setPly] = useState(0);

  const goTo = useCallback(
    (target: number) => {
      setPly(Math.min(lastPly, Math.max(0, Math.trunc(target))));
    },
    [lastPly],
  );
  const first = useCallback(() => {
    setPly(0);
  }, []);
  const previous = useCallback(() => {
    setPly((current) => Math.max(0, current - 1));
  }, []);
  const next = useCallback(() => {
    setPly((current) => Math.min(lastPly, current + 1));
  }, [lastPly]);
  const last = useCallback(() => {
    setPly(lastPly);
  }, [lastPly]);

  return useMemo(() => {
    const lastMove = ply === 0 ? null : (game.moves[ply - 1] ?? null);
    return {
      ply,
      lastPly,
      fen: lastMove?.fenAfter ?? game.startFen,
      lastMove,
      goTo,
      first,
      previous,
      next,
      last,
    };
  }, [game, ply, lastPly, goTo, first, previous, next, last]);
}
