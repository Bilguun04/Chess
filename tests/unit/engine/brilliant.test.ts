import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  isBrilliantMove,
  materialBalance,
  sacrificedMaterial,
  type BrilliantMoveInput,
} from '../../../src/engine/brilliant.ts';
import { REVIEW_CONFIG } from '../../../src/engine/config.ts';
import { evaluation, type LineSpec } from '../../helpers/evaluations.ts';

const CONFIG = REVIEW_CONFIG;

/** Kasparov–Topalov 1999, before 24. Rxd4!! */
const KASPAROV_FEN = 'b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 1 24';
const KASPAROV_LINE = 'd1d4 c5d4 e1e7 a7b6 f4d4 b6a5 b2b4 a5a4';

/** Légal's mate setup, before 5. Nxe5: the queen is offered and mate follows. */
const LEGAL_FEN = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
const LEGAL_LINE = 'f3e5 g4d1 c4f7 e8e7 c3d5';

function fenAfter(fen: string, uci: string): string {
  const chess = new Chess(fen);
  chess.move(uci);
  return chess.fen();
}

/** A candidate where the engine's line (starting with the move) is `line`. */
function candidate(
  fen: string,
  line: string,
  overrides: Partial<BrilliantMoveInput> = {},
  lines: LineSpec[] = [[line, 150]],
  depth = 18,
): BrilliantMoveInput {
  const uci = line.split(' ')[0] ?? '';
  const reply = line.split(' ').slice(1).join(' ');
  return {
    fenBefore: fen,
    uci,
    before: evaluation(fen, lines, depth),
    after: evaluation(fenAfter(fen, uci), [[reply, -150]], depth),
    forced: false,
    inCheck: false,
    cpLoss: 0,
    gameReply: null,
    winBefore: 55,
    winAfter: 63,
    ...overrides,
  };
}

describe('materialBalance', () => {
  it('is zero in the start position and counts standard piece values', () => {
    expect(materialBalance(new Chess(), 'w')).toBe(0);
    expect(materialBalance(new Chess('4k3/8/8/8/8/8/8/R3K2Q w - - 0 1'), 'w')).toBe(14);
    expect(materialBalance(new Chess('4k3/8/8/8/8/8/8/R3K2Q w - - 0 1'), 'b')).toBe(-14);
  });
});

describe('sacrificedMaterial', () => {
  it('measures a rook-for-pawn exchange sacrifice that stays sacrificed (Kasparov)', () => {
    // Rxd4 (+1) cxd4 (-5): after Re7+ White is 4 down, after Qxd4+ (+1) still 3 down.
    expect(sacrificedMaterial(KASPAROV_FEN, KASPAROV_LINE.split(' '), 6)).toBe(3);
    // Within 4 plies only the first checkpoint (after Re7+) is visible.
    expect(sacrificedMaterial(KASPAROV_FEN, KASPAROV_LINE.split(' '), 4)).toBe(4);
  });

  it('measures a queen sacrifice that ends in mate (Légal)', () => {
    expect(sacrificedMaterial(LEGAL_FEN, LEGAL_LINE.split(' '), 6)).toBe(7);
  });

  it('is zero for an even trade', () => {
    const fen = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
    expect(sacrificedMaterial(fen, ['b5c6', 'd7c6'], 6)).toBe(0);
  });

  it('is zero for a recapture', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';
    expect(sacrificedMaterial(fen, ['d8d5', 'b1c3'], 6)).toBe(0);
  });

  it('does not credit material that was already capturable before the move', () => {
    // Blackburne–Shilling: after 3...Nd4, Nxe5 takes a pawn White could already capture.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    expect(sacrificedMaterial(fen, ['c6d4', 'f3e5', 'd8g5', 'e5f7', 'g5g2', 'h1f1'], 6)).toBe(0);
  });

  it('does not credit a piece that was already hanging (Kasparov 26. Qxd4+ Kxa5)', () => {
    const fen = 'b2r3r/4Rp1p/pk1q1np1/Np1P4/3p1Q2/P4PPB/1PP4P/1K6 w - - 2 26';
    expect(sacrificedMaterial(fen, ['f4d4', 'b6a5', 'b2b4', 'a5a4', 'd4c3', 'd6d5'], 6)).toBe(0);
  });

  it('does not credit a piece that was already attacked where it stood (29... Bb7 30. Rxb7)', () => {
    // Kasparov–Topalov: 29. Ra7 attacks the a8 bishop, so 29... Bb7 gives up a piece that
    // was lost anyway.
    const fen = 'b2r3r/R4p1p/p4np1/1p1q4/kP6/P1Q2PPB/2P4P/1K6 b - - 1 29';
    expect(sacrificedMaterial(fen, ['a8b7', 'a7b7', 'd5c4', 'c3f6'], 6)).toBe(0);
  });

  it('requires the reply to capture (Kasparov 7. Nge2 h5: material is lost only later)', () => {
    const fen = 'rnbqk2r/p3ppbp/2pp1np1/1p6/3PP3/2N1BP2/PPPQ2PP/R3KBNR w KQkq - 0 7';
    expect(sacrificedMaterial(fen, ['g1e2', 'h7h5', 'e4e5', 'd6e5', 'd4e5', 'd8d2'], 6)).toBe(0);
  });

  it('needs the opponent’s reply to count anything', () => {
    expect(sacrificedMaterial(LEGAL_FEN, ['f3e5'], 6)).toBe(0);
    expect(sacrificedMaterial(LEGAL_FEN, LEGAL_LINE.split(' '), 1)).toBe(0);
  });

  it('stops at the first illegal move in the line', () => {
    expect(sacrificedMaterial(LEGAL_FEN, ['f3e5', 'g4d1', 'a1a8'], 6)).toBe(8);
  });
});

describe('isBrilliantMove', () => {
  it('accepts a sound, best-move exchange sacrifice (Kasparov 24. Rxd4!!)', () => {
    expect(isBrilliantMove(candidate(KASPAROV_FEN, KASPAROV_LINE), CONFIG)).toBe(true);
  });

  it('accepts a sound queen sacrifice leading to mate (Légal)', () => {
    expect(isBrilliantMove(candidate(LEGAL_FEN, LEGAL_LINE), CONFIG)).toBe(true);
  });

  it('accepts a near-best sacrifice within the allowed loss', () => {
    expect(isBrilliantMove(candidate(LEGAL_FEN, LEGAL_LINE, { cpLoss: 8 }), CONFIG)).toBe(true);
  });

  it.each([
    ['an unsound sacrifice (large loss)', { cpLoss: 300, winAfter: 20 }],
    ['a sacrifice that leaves the mover losing', { winAfter: 35 }],
    ['a sacrifice in an already winning position', { winBefore: 95 }],
    ['a forced move', { forced: true }],
    ['a move out of check', { inCheck: true }],
  ])('rejects %s', (_label, overrides) => {
    expect(isBrilliantMove(candidate(LEGAL_FEN, LEGAL_LINE, overrides), CONFIG)).toBe(false);
  });

  it('rejects a sacrifice found by a shallow search', () => {
    expect(isBrilliantMove(candidate(LEGAL_FEN, LEGAL_LINE, {}, undefined, 8), CONFIG)).toBe(false);
  });

  it('rejects a move whose engine line does not sacrifice anything', () => {
    const fen = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
    expect(isBrilliantMove(candidate(fen, 'b5c6 d7c6 e1g1'), CONFIG)).toBe(false);
  });

  it('rejects a pawn gambit (below the sacrifice threshold)', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(isBrilliantMove(candidate(fen, 'f2f4 e5f4 g1f3'), CONFIG)).toBe(false);
  });

  it('accepts a sacrifice the engine would decline but the opponent took in the game', () => {
    // The engine's line declines the rook (24... Kb6); Topalov took it (24... cxd4).
    const declined = 'd1d4 a7b6 b2b4 d6f4';
    const input = candidate(KASPAROV_FEN, declined, {
      gameReply: { uci: 'c5d4', continuation: ['e1e7', 'a7b6', 'f4d4', 'b6a5'] },
    });

    expect(sacrificedMaterial(KASPAROV_FEN, declined.split(' '), 6)).toBe(0);
    expect(isBrilliantMove(input, CONFIG)).toBe(true);
  });

  it('does not credit a game reply that does not capture', () => {
    const input = candidate(KASPAROV_FEN, 'd1d4 a7b6 b2b4 d6f4', {
      gameReply: { uci: 'a7b6', continuation: ['b2b4', 'd6f4'] },
    });
    expect(isBrilliantMove(input, CONFIG)).toBe(false);
  });

  it('uses the engine reply line when the move is not among the MultiPV lines', () => {
    // Only a quiet move is in the MultiPV lines; the sacrifice line comes from the next position.
    const input = candidate(LEGAL_FEN, LEGAL_LINE, {}, [['h2h3 g4f3', 150]]);
    expect(isBrilliantMove(input, CONFIG)).toBe(true);
  });
});
