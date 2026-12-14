/**
 * Brilliant move detection (heuristic).
 *
 * Stockfish has no notion of "brilliant". A move is labeled brilliant only when ALL hold:
 *  1. It is not forced: the position had more than one legal move and the mover was not
 *     in check (escaping check is a forced response).
 *  2. It is objectively strong: the engine's best move, or within `maxCpLoss` of it.
 *  3. It is a genuine sacrifice, verified along a concrete line: the engine's principal
 *     variation, or the reply actually played in the game followed by the engine's best line
 *     from there (a sacrifice the engine would decline, but the opponent accepted):
 *     a. the opponent's reply captures material, and that capture is new: either it takes
 *        the piece that just moved and that piece could not be captured where it stood, or
 *        it was not a legal move before this move. Material that was already attacked is
 *        not credited to this move (a doomed piece given up elsewhere is not a sacrifice);
 *     b. measured after each of the mover's own follow-up moves (so a pending recapture
 *        always gets its turn), the mover stays down at least `minSacrifice` points within
 *        the inspected horizon. Trades, recaptures and material won straight back do not count.
 *  4. The engine still likes the mover's position afterwards (`minWinAfter`), and the
 *     position was not already completely won before the move (`maxWinBefore`), where
 *     almost any sacrifice works.
 *  5. Both searches reached at least `minDepth`, so the verdict is not search noise.
 *
 * Precision is preferred over recall: missing a brilliant move is better than labeling
 * ordinary moves brilliant.
 *
 * Known limitations:
 *  - Material is counted with fixed values (P1 N3 B3 R5 Q9); positional sacrifices of
 *    under 2 points (e.g. most pawn gambits) are never brilliant.
 *  - The sacrifice must be taken immediately, in the engine's line or in the game. A
 *    sacrifice that is declined in both, or only taken after an intermediate move, is not
 *    detected.
 *  - "New" capture means newly legal. A sacrifice that works by removing a defender (an
 *    already-attacked piece is left undefended) is not detected.
 *  - Sacrifices whose material is regained within the horizon are not counted, even when
 *    the idea is deep.
 *  - The verdict depends on the depth and quality of the (lite) engine's search.
 */
import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { EngineEvaluation } from '../types/analysis.ts';
import type { Color } from '../types/chess.ts';
import type { ReviewConfig } from './config.ts';

const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface BrilliantMoveInput {
  fenBefore: string;
  uci: string;
  before: EngineEvaluation;
  after: EngineEvaluation;
  forced: boolean;
  /** The mover was in check before the move. */
  inCheck: boolean;
  cpLoss: number;
  /**
   * The opponent's reply actually played in the game and the engine's best line from the
   * position after it, or null when the game ended with this move.
   */
  gameReply: { uci: string; continuation: string[] } | null;
  /** Mover's winning chances (0–100) before the move and after it. */
  winBefore: number;
  winAfter: number;
}

export function isBrilliantMove(input: BrilliantMoveInput, config: ReviewConfig): boolean {
  const rules = config.brilliant;
  if (input.forced || input.inCheck) return false;
  if (input.cpLoss > rules.maxCpLoss) return false;
  if (input.winBefore > rules.maxWinBefore || input.winAfter < rules.minWinAfter) return false;
  if (input.before.depth < rules.minDepth) return false;
  if (input.after.terminal === null && input.after.depth < rules.minDepth) return false;

  const lines = [engineLine(input)];
  if (input.gameReply) {
    lines.push([input.uci, input.gameReply.uci, ...input.gameReply.continuation]);
  }
  return lines.some(
    (line) => sacrificedMaterial(input.fenBefore, line, rules.horizonPlies) >= rules.minSacrifice,
  );
}

/**
 * The engine's continuation starting with the played move: its own MultiPV line when it is
 * one (same search), otherwise the move followed by the best line of the next position.
 */
function engineLine(input: BrilliantMoveInput): string[] {
  const ownLine = input.before.lines.find((line) => line.moves[0] === input.uci);
  if (ownLine) return ownLine.moves;
  return [input.uci, ...(input.after.lines[0]?.moves ?? [])];
}

/**
 * Material the mover gives up and does not get back, along `line` (UCI moves starting with
 * the mover's move) within `horizonPlies`. Returns 0 unless the opponent's reply is a new
 * capture (see the module comment). The deficit is the smallest one seen after each of the
 * mover's follow-up moves; if the line has none, the deficit right after the reply is used.
 */
export function sacrificedMaterial(fen: string, line: string[], horizonPlies: number): number {
  const chess = new Chess(fen);
  const mover = chess.turn();
  const start = materialBalance(chess, mover);
  const [moveUci, replyUci, ...rest] = line.slice(0, horizonPlies);
  if (moveUci === undefined || replyUci === undefined) return 0;

  const move = tryMove(chess, moveUci);
  const reply = move ? tryMove(chess, replyUci) : null;
  if (!move || !reply?.captured) return 0;
  const alreadyCapturable =
    reply.to === move.to ? couldCaptureOn(fen, move.from) : couldPlay(fen, reply.lan);
  if (alreadyCapturable) return 0;

  let bestBalance = -Infinity;
  for (const [index, uci] of rest.entries()) {
    if (!tryMove(chess, uci)) break;
    // Even indexes of `rest` are the mover's moves.
    if (index % 2 === 0) bestBalance = Math.max(bestBalance, materialBalance(chess, mover));
  }
  if (bestBalance === -Infinity) {
    bestBalance = materialBalance(new Chess(reply.after), mover);
  }
  return Math.max(0, start - bestBalance);
}

function tryMove(chess: Chess, uci: string): Move | null {
  try {
    return chess.move(uci);
  } catch {
    return null;
  }
}

/** Whether the opponent, had it been their turn before the move, could play `uci`. */
function couldPlay(fen: string, uci: string): boolean {
  return opponentMovesBefore(fen)?.some((m) => m.lan === uci) ?? true;
}

/** Whether the opponent, had it been their turn before the move, could capture on `square`. */
function couldCaptureOn(fen: string, square: string): boolean {
  return opponentMovesBefore(fen)?.some((m) => m.to === square && m.captured) ?? true;
}

/** The opponent's legal moves in the position before the move, as if it were their turn. */
function opponentMovesBefore(fen: string): Move[] | null {
  const fields = fen.split(' ');
  fields[1] = fields[1] === 'w' ? 'b' : 'w';
  fields[3] = '-';
  try {
    return new Chess(fields.join(' ')).moves({ verbose: true });
  } catch {
    // The swapped position cannot be built: callers then do not credit a sacrifice.
    return null;
  }
}

/** Material of `color` minus the opponent's, in pawns. */
export function materialBalance(chess: Chess, color: Color): number {
  let balance = 0;
  for (const row of chess.board()) {
    for (const square of row) {
      if (square) balance += (square.color === color ? 1 : -1) * PIECE_VALUES[square.type];
    }
  }
  return balance;
}
