import type {
  EngineEvaluation,
  EngineScore,
  PrincipalVariation,
} from '../../src/types/analysis.ts';

/** Engine line: first entry is the PV (space-separated UCI moves), second the side-to-move score. */
export type LineSpec = [pv: string, score: number | { mate: number }];

/** Builds a deterministic engine evaluation for tests. Scores are from the side to move. */
export function evaluation(fen: string, lines: LineSpec[], depth = 16): EngineEvaluation {
  const pvs: PrincipalVariation[] = lines.map(([pv, score], index) => ({
    rank: index + 1,
    depth,
    score: toScore(score),
    bound: 'exact',
    moves: pv === '' ? [] : pv.split(' '),
  }));
  return { fen, depth, bestMove: pvs[0]?.moves[0] ?? null, lines: pvs, terminal: null };
}

function toScore(score: number | { mate: number }): EngineScore {
  return typeof score === 'number'
    ? { kind: 'cp', value: score }
    : { kind: 'mate', value: score.mate };
}
