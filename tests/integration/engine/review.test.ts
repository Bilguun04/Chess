import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { reviewGame } from '../../../src/engine/review.ts';
import type { EngineEvaluation, GameEvaluation } from '../../../src/types/analysis.ts';
import type { ParsedGame } from '../../../src/types/chess.ts';
import { parsePgn } from '../../../src/utils/pgn.ts';
import { evaluation, type LineSpec } from '../../helpers/evaluations.ts';

function parse(pgn: string): ParsedGame {
  const result = parsePgn(pgn);
  if (!result.ok) throw new Error(result.error.code);
  return result.game;
}

function fixture(name: string): ParsedGame {
  return parse(readFileSync(new URL(`../../fixtures/pgn/${name}`, import.meta.url), 'utf8'));
}

type Override = (index: number, fen: string) => LineSpec[] | null;

/**
 * Deterministic "engine": in every position the played move is the best line, an
 * alternative legal move is second, and the position is level (score 0). `override`
 * replaces the lines of chosen positions.
 */
function evaluateGame(game: ParsedGame, override: Override = () => null): GameEvaluation {
  const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
  const positions: EngineEvaluation[] = fens.map((fen, index) => {
    const custom = override(index, fen);
    if (custom) return evaluation(fen, custom);
    const chess = new Chess(fen);
    const legal = chess.moves({ verbose: true }).map((m) => m.lan);
    if (legal.length === 0) {
      return {
        ...evaluation(fen, [['', chess.isCheckmate() ? { mate: 0 } : 0]], 0),
        terminal: chess.isCheckmate() ? 'checkmate' : 'draw',
      };
    }
    const played = game.moves[index]?.uci ?? legal[0] ?? '';
    const alternative = legal.find((m) => m !== played);
    return evaluation(
      fen,
      alternative
        ? [
            [played, 0],
            [alternative, -10],
          ]
        : [[played, 0]],
    );
  });
  return { depth: 16, multiPv: 2, positions };
}

describe('reviewGame', () => {
  it('produces one analysis per move and a score for every position', () => {
    const game = fixture('resignation-midgame.pgn');

    const review = reviewGame(game, evaluateGame(game));

    expect(review.moves).toHaveLength(game.moves.length);
    expect(review.positions).toHaveLength(game.moves.length + 1);
    expect(review.depth).toBe(16);
    expect(review.multiPv).toBe(2);
    expect(review.moves.map((m) => m.san)).toEqual(game.moves.map((m) => m.san));
  });

  it('rates a game of engine moves as best moves with full accuracy', () => {
    const game = fixture('castling-en-passant.pgn');

    const review = reviewGame(game, evaluateGame(game));

    expect(new Set(review.moves.map((m) => m.classification))).toEqual(new Set(['best']));
    expect(review.accuracy.white.accuracy).toBeCloseTo(100, 0);
    expect(review.accuracy.black.accuracy).toBeCloseTo(100, 0);
    expect(review.accuracy.white.moves).toBe(9);
    expect(review.accuracy.black.moves).toBe(9);
    expect(review.counts.white.best).toBe(9);
    expect(review.counts.black.best).toBe(9);
  });

  it('credits a sacrifice accepted in the game (Elephant Trap: 6. Nxd5 Nxd5 7. Bxd8)', () => {
    const game = fixture('resignation-midgame.pgn');

    const review = reviewGame(game, evaluateGame(game));

    const brilliant = review.moves.filter((m) => m.classification === 'brilliant');
    expect(brilliant.map((m) => m.san)).toEqual(['Nxd5']);
    expect(brilliant[0]?.color).toBe('b');
  });

  it('finds the brilliant sacrifice and a blunder in Kasparov–Topalov', () => {
    const game = fixture('kasparov-topalov-1999.pgn');
    const rxd4 = 46; // index of the position before 24. Rxd4 (ply 47)
    const blunderPly = 10; // 5... c6, made a blunder for this test
    const review = reviewGame(
      game,
      evaluateGame(game, (index, fen) => {
        if (index === rxd4) {
          return [
            ['d1d4 c5d4 e1e7 a7b6 f4d4 b6a5 b2b4 a5a4', 150],
            ['f4f6', 0],
          ];
        }
        // Black's best move was something else, and after c6 White is +500.
        if (index === blunderPly - 1)
          return [
            ['e8g8', 0],
            ['a7a6', -5],
          ];
        if (index === blunderPly) {
          const chess = new Chess(fen);
          return [[chess.moves({ verbose: true })[0]?.lan ?? '', 500]];
        }
        return null;
      }),
    );

    const brilliant = review.moves.filter((m) => m.classification === 'brilliant');
    expect(brilliant.map((m) => `${String(m.moveNumber)}. ${m.san}`)).toEqual(['24. Rxd4']);

    const blunder = review.moves[blunderPly - 1];
    expect(blunder).toMatchObject({ san: 'c6', classification: 'blunder', cpLoss: 500 });
    expect(blunder?.bestMoveSan).toBe('O-O');
    expect(review.counts.black.blunder).toBe(1);
    expect(review.counts.white.brilliant).toBe(1);
    expect(review.accuracy.black.accuracy ?? 100).toBeLessThan(review.accuracy.white.accuracy ?? 0);
  });

  it('recognises a great move when the alternative is much worse', () => {
    const game = fixture('resignation-midgame.pgn');
    const review = reviewGame(
      game,
      evaluateGame(game, (index) =>
        index === 0
          ? [
              ['d2d4', 100],
              ['a2a3', -300],
            ]
          : null,
      ),
    );

    expect(review.moves[0]?.classification).toBe('great');
  });

  it('marks forced moves and never calls them great or brilliant', () => {
    // 2... g6 is the only legal reply to 2. Qh5+.
    const game = parse('1. e4 f5 2. Qh5+ g6 3. Qxg6+ hxg6 0-1');
    const review = reviewGame(
      game,
      evaluateGame(game, (index) => (index === 3 ? [['g7g6', 100]] : null)),
    );

    expect(review.moves[3]).toMatchObject({ san: 'g6', forced: true, classification: 'best' });
  });

  it('scores the final checkmate and keeps the mating move best', () => {
    const game = fixture('checkmate.pgn');
    const review = reviewGame(
      game,
      evaluateGame(game, (index) =>
        index === 6
          ? [
              ['h5f7', { mate: 1 }],
              ['c4f7', 50],
            ]
          : null,
      ),
    );

    expect(review.positions.at(-1)).toMatchObject({
      score: { kind: 'mate', winner: 'w', moves: 0 },
      cp: 1000,
    });
    expect(review.moves.at(-1)).toMatchObject({ san: 'Qxf7#', classification: 'great' });
  });

  it('reports positions from White’s perspective', () => {
    const game = parse('1. e4 e5 2. Nf3 Nc6 1/2-1/2');
    const review = reviewGame(
      game,
      // Black to move after 1. e4, and Black is -80: White is +80.
      evaluateGame(game, (index) => (index === 1 ? [['e7e5', -80]] : null)),
    );

    expect(review.positions[1]).toMatchObject({ score: { kind: 'cp', cp: 80 }, cp: 80 });
    expect(review.positions[1]?.winPercent).toBeGreaterThan(50);
  });

  it('is deterministic', () => {
    const game = fixture('castling-en-passant.pgn');
    const evaluations = evaluateGame(game);

    expect(reviewGame(game, evaluations)).toEqual(reviewGame(game, evaluations));
  });

  it('rejects evaluations that do not match the game', () => {
    const game = fixture('checkmate.pgn');
    const evaluations = evaluateGame(game);

    expect(() =>
      reviewGame(game, { ...evaluations, positions: evaluations.positions.slice(1) }),
    ).toThrow(/expected 8 position evaluations/i);
  });
});
