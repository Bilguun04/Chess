import type { PlayerAccuracy } from '../../types/analysis.ts';
import type { Color, Player } from '../../types/chess.ts';
import { formatAccuracy } from '../../utils/format.ts';

interface PlayerBarProps {
  player: Player;
  color: Color;
  /** Shown once the analysis is complete. */
  accuracy: PlayerAccuracy | null;
}

/** Player name, rating and accuracy, shown above and below the board. */
export function PlayerBar({ player, color, accuracy }: PlayerBarProps) {
  const side = color === 'w' ? 'White' : 'Black';
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <div className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 rounded-full border border-stone-500 ${
            color === 'w' ? 'bg-white' : 'bg-stone-900'
          }`}
        />
        <span className="sr-only">{side}:</span>
        <span className="truncate font-semibold">{player.username}</span>
        {player.rating !== null && (
          <span className="text-sm text-stone-600">({player.rating})</span>
        )}
      </div>
      {accuracy && (
        <span className="shrink-0 rounded bg-stone-200 px-2 py-0.5 text-sm font-semibold tabular-nums">
          <span className="sr-only">{side} accuracy </span>
          {formatAccuracy(accuracy.accuracy)}
        </span>
      )}
    </div>
  );
}
