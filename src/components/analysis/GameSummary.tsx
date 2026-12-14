import type { GameAnalysis } from '../../types/analysis.ts';
import type { Player } from '../../types/chess.ts';
import { formatAccuracy } from '../../utils/format.ts';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from './classification-meta.ts';

interface GameSummaryProps {
  analysis: GameAnalysis;
  white: Player;
  black: Player;
}

/** Accuracy and the number of moves in each classification, per player. */
export function GameSummary({ analysis, white, black }: GameSummaryProps) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Game summary</caption>
      <thead>
        <tr className="text-stone-500">
          <th scope="col" className="py-1 text-left font-normal">
            <span className="sr-only">Classification</span>
          </th>
          <th
            scope="col"
            className="max-w-24 truncate py-1 text-right font-semibold text-stone-800"
          >
            {white.username}
          </th>
          <th
            scope="col"
            className="max-w-24 truncate py-1 text-right font-semibold text-stone-800"
          >
            {black.username}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-b border-stone-200">
          <th scope="row" className="py-1.5 text-left font-semibold">
            Accuracy
          </th>
          <td className="py-1.5 text-right text-base font-semibold tabular-nums">
            {formatAccuracy(analysis.accuracy.white.accuracy)}
          </td>
          <td className="py-1.5 text-right text-base font-semibold tabular-nums">
            {formatAccuracy(analysis.accuracy.black.accuracy)}
          </td>
        </tr>
        {CLASSIFICATION_ORDER.map((classification) => {
          const meta = CLASSIFICATION_META[classification];
          return (
            <tr key={classification}>
              <th scope="row" className="py-0.5 text-left font-normal">
                <span className={`inline-block w-6 font-bold ${meta.text}`} aria-hidden="true">
                  {meta.symbol}
                </span>
                {meta.label}
              </th>
              <td className="py-0.5 text-right tabular-nums">
                {analysis.counts.white[classification]}
              </td>
              <td className="py-0.5 text-right tabular-nums">
                {analysis.counts.black[classification]}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
