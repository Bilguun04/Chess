import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import type { GameAnalysis, MoveClassification } from '../../types/analysis.ts';
import { formatEvaluation, movePrefix } from '../../utils/format.ts';
import { CLASSIFICATION_META } from './classification-meta.ts';

interface EvaluationGraphProps {
  analysis: GameAnalysis;
  ply: number;
  onSelect: (ply: number) => void;
}

interface GraphPoint {
  ply: number;
  /** White's winning chances, 0–100. */
  white: number;
  label: string;
  evaluation: string;
}

/** Moves marked on the graph: the ones worth jumping to. */
const MARKED: ReadonlySet<MoveClassification> = new Set([
  'brilliant',
  'great',
  'mistake',
  'blunder',
]);

const GRAPH_HEIGHT = 112;

/**
 * White's winning chances over the game (light area = White, dark = Black). Clicking
 * jumps to that position; the move list offers the same navigation by keyboard.
 */
export function EvaluationGraph({ analysis, ply, onSelect }: EvaluationGraphProps) {
  const data = useMemo<GraphPoint[]>(
    () =>
      analysis.positions.map((position, index) => {
        const move = analysis.moves[index - 1];
        return {
          ply: index,
          white: position.winPercent,
          label: move ? `${movePrefix(move.moveNumber, move.color)} ${move.san}` : 'Start',
          evaluation: formatEvaluation(position.score),
        };
      }),
    [analysis],
  );

  const marked = analysis.moves.filter((move) => MARKED.has(move.classification));

  return (
    <div
      role="img"
      aria-label="Evaluation graph: White's winning chances after each move"
      className="overflow-hidden rounded-md bg-stone-800 ring-1 ring-stone-300"
      style={{ height: GRAPH_HEIGHT }}
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 320, height: GRAPH_HEIGHT }}
      >
        <AreaChart
          data={data}
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          onClick={(state) => {
            const index = Number(state.activeTooltipIndex);
            if (Number.isInteger(index)) onSelect(index);
          }}
          className="cursor-pointer"
        >
          <XAxis dataKey="ply" type="number" domain={[0, data.length - 1]} hide />
          <YAxis domain={[0, 100]} hide />
          <ReferenceLine y={50} stroke="#78716c" strokeDasharray="3 3" />
          <Area
            type="monotone"
            dataKey="white"
            baseValue={0}
            stroke="none"
            fill="#f5f5f4"
            fillOpacity={1}
            isAnimationActive={false}
          />
          <ReferenceLine x={ply} stroke="#22d3ee" strokeWidth={2} />
          {marked.map((move) => (
            <ReferenceDot
              key={move.ply}
              x={move.ply}
              y={analysis.positions[move.ply]?.winPercent ?? 50}
              r={3.5}
              fill={CLASSIFICATION_META[move.classification].hex}
              stroke="#1c1917"
            />
          ))}
          <Tooltip
            content={GraphTooltip}
            cursor={{ stroke: '#a8a29e' }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function GraphTooltip({ active, payload }: TooltipContentProps) {
  const point = payload[0]?.payload as GraphPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded bg-white px-2 py-1 text-xs shadow">
      <span className="font-mono">{point.label}</span>{' '}
      <span className="font-mono font-semibold">{point.evaluation}</span>
    </div>
  );
}
