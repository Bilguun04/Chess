/**
 * Player accuracy (0–100) from winning chances.
 *
 * This is an independent implementation of the method Lichess publishes (lila, AGPL-3.0:
 * modules/analyse/src/main/AccuracyPercent.scala; statistics helpers from scalalib, MIT).
 * No Lichess code is copied; the formulas and constants are reproduced with attribution.
 * The result is NOT Chess.com's proprietary accuracy score.
 *
 * - Move accuracy: an exponential curve of the mover's drop in winning chances, fitted
 *   by Lichess, plus a 1-point bonus for imperfect analysis; 100 if the chances did not drop.
 * - Game accuracy: the average of
 *     a) a volatility-weighted mean of move accuracies, where each move is weighted by the
 *        standard deviation of winning chances in a window around it (calm positions
 *        weigh less, critical ones more), and
 *     b) the harmonic mean, which punishes a few very bad moves more than an average does.
 */
import type { Color } from '../types/chess.ts';

const CURVE_SCALE = 103.1668100711649;
const CURVE_DECAY = 0.04354415386753951;
const CURVE_OFFSET = -3.166924740191411;
const UNCERTAINTY_BONUS = 1;

const MIN_WINDOW = 2;
const MAX_WINDOW = 8;
const MIN_WEIGHT = 0.5;
const MAX_WEIGHT = 12;

/** Accuracy of one move from the mover's winning chances (0–100) before and after it. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const drop = winBefore - winAfter;
  const raw = CURVE_SCALE * Math.exp(-CURVE_DECAY * drop) + CURVE_OFFSET + UNCERTAINTY_BONUS;
  return clamp(raw, 0, 100);
}

/**
 * @param whiteWinPercents White's winning chances for every position: the start position,
 *   then the position after each move.
 * @param startColor The side that made the first move.
 * @returns Accuracy per player, or null for a player who made no moves.
 */
export function gameAccuracy(
  whiteWinPercents: readonly number[],
  startColor: Color,
): { white: number | null; black: number | null } {
  const moveCount = whiteWinPercents.length - 1;
  if (moveCount < 1) return { white: null, black: null };

  const weights = volatilityWeights(whiteWinPercents);
  const byColor: Record<Color, { accuracy: number; weight: number }[]> = { w: [], b: [] };

  for (let i = 0; i < moveCount; i++) {
    const color: Color = i % 2 === 0 ? startColor : startColor === 'w' ? 'b' : 'w';
    const before = at(whiteWinPercents, i);
    const after = at(whiteWinPercents, i + 1);
    const accuracy =
      color === 'w' ? moveAccuracy(before, after) : moveAccuracy(100 - before, 100 - after);
    byColor[color].push({ accuracy, weight: at(weights, i) });
  }

  return { white: combine(byColor.w), black: combine(byColor.b) };
}

/**
 * One weight per move: the population standard deviation of winning chances over a
 * sliding window, clamped to [0.5, 12]. The window grows with game length (2–8 positions);
 * the first moves reuse the first window so every move gets a weight.
 */
function volatilityWeights(winPercents: readonly number[]): number[] {
  const moveCount = winPercents.length - 1;
  const size = clamp(Math.floor(moveCount / 10), MIN_WINDOW, MAX_WINDOW);
  const windows: number[][] = [];
  const first = winPercents.slice(0, size);
  for (let i = 0; i < size - 2; i++) windows.push(first);
  for (let start = 0; start + size <= winPercents.length; start++) {
    windows.push(winPercents.slice(start, start + size));
  }
  return windows.map((window) => clamp(standardDeviation(window), MIN_WEIGHT, MAX_WEIGHT));
}

function combine(moves: { accuracy: number; weight: number }[]): number | null {
  if (moves.length === 0) return null;
  const totalWeight = moves.reduce((sum, m) => sum + m.weight, 0);
  const weighted = moves.reduce((sum, m) => sum + m.accuracy * m.weight, 0) / totalWeight;
  // Each value is floored at 1 so a 0% move cannot divide by zero.
  const harmonic = moves.length / moves.reduce((sum, m) => sum + 1 / Math.max(1, m.accuracy), 0);
  return (weighted + harmonic) / 2;
}

function standardDeviation(values: readonly number[]): number {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function at(values: readonly number[], index: number): number {
  const value = values[index];
  if (value === undefined) throw new RangeError(`Index ${String(index)} out of range`);
  return value;
}
