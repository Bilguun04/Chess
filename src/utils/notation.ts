import { Chess } from 'chess.js';

/**
 * Converts an engine line (UCI moves) played from `fen` into SAN, for display.
 * Stops at `maxMoves`, or at the first move that is not legal.
 */
export function uciLineToSan(fen: string, line: readonly string[], maxMoves: number): string[] {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  const san: string[] = [];
  for (const uci of line.slice(0, maxMoves)) {
    try {
      san.push(chess.move(uci).san);
    } catch {
      break;
    }
  }
  return san;
}
