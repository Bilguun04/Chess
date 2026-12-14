import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PGN_LIMITS, parsePgn } from '../../src/utils/pgn.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/pgn/${name}`, import.meta.url), 'utf8');
}

function parseOk(pgn: string) {
  const result = parsePgn(pgn);
  if (!result.ok) throw new Error(`Expected success, got ${result.error.code}`);
  return result.game;
}

describe('parsePgn', () => {
  it('reconstructs every move with the positions before and after it', () => {
    const game = parseOk(fixture('checkmate.pgn'));

    expect(game.moves).toHaveLength(7);
    expect(game.startFen).toBe(START_FEN);
    expect(game.moves[0]).toEqual({
      ply: 1,
      moveNumber: 1,
      color: 'w',
      san: 'e4',
      uci: 'e2e4',
      fenBefore: START_FEN,
      fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    });
    expect(game.moves[1]).toMatchObject({ ply: 2, moveNumber: 1, color: 'b', san: 'e5' });
    expect(game.moves[6]).toMatchObject({ ply: 7, moveNumber: 4, san: 'Qxf7#', uci: 'h5f7' });
    expect(game.finalFen).toBe(game.moves[6]?.fenAfter);
  });

  it('chains positions so each move starts where the previous one ended', () => {
    const { moves } = parseOk(fixture('castling-en-passant.pgn'));

    for (let i = 1; i < moves.length; i++) {
      expect(moves[i]?.fenBefore).toBe(moves[i - 1]?.fenAfter);
    }
  });

  it('reads players, ratings and result from the headers', () => {
    const game = parseOk(fixture('checkmate.pgn'));

    expect(game.white).toEqual({ username: 'WhitePlayer', rating: 1500 });
    expect(game.black).toEqual({ username: 'BlackPlayer', rating: 1480 });
    expect(game.result).toBe('1-0');
    expect(game.headers['Event']).toBe('Fixture: checkmate');
  });

  it('uses neutral names and null ratings when headers are missing', () => {
    const game = parseOk('1. f3 e5 2. g4 Qh4#');

    expect(game.white).toEqual({ username: 'White', rating: null });
    expect(game.black).toEqual({ username: 'Black', rating: null });
  });

  it('handles Chess.com PGNs with clock comments and a SetUp/FEN header', () => {
    const game = parseOk(fixture('chesscom-clock-comments.pgn'));

    expect(game.moves.map((m) => m.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    expect(game.result).toBe('0-1');
    expect(game.startFen).toBe(START_FEN);
  });

  it('encodes castling, en passant and promotions as UCI moves', () => {
    const special = parseOk(fixture('castling-en-passant.pgn')).moves;
    expect(special.find((m) => m.san === 'exd6')?.uci).toBe('e5d6');
    expect(special.find((m) => m.san === 'O-O-O')?.uci).toBe('e8c8');
    expect(special.find((m) => m.san === 'O-O')?.uci).toBe('e1g1');

    const promotions = parseOk(fixture('promotion.pgn')).moves;
    expect(promotions.find((m) => m.san === 'exd8=Q+')?.uci).toBe('e7d8q');
    expect(promotions.find((m) => m.san === 'gxh1=N')?.uci).toBe('g2h1n');
  });

  it('accepts a decided result without a terminal position (resignation)', () => {
    expect(parseOk(fixture('resignation-midgame.pgn')).result).toBe('1-0');
  });

  it('accepts a stalemate', () => {
    expect(parseOk(fixture('stalemate.pgn')).result).toBe('1/2-1/2');
  });

  it.each([
    ['checkmate by white', '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#', '1-0'],
    ['checkmate by black', '1. f3 e5 2. g4 Qh4#', '0-1'],
  ])(
    'derives the result from a terminal position (%s) when the header is missing',
    (_l, pgn, result) => {
      expect(parseOk(pgn).result).toBe(result);
    },
  );

  it('derives a draw from a stalemate when the result is unknown', () => {
    const pgn = fixture('stalemate.pgn')
      .replace('[Result "1/2-1/2"]', '[Result "*"]')
      .replace(/1\/2-1\/2\s*$/, '*');
    expect(parseOk(pgn).result).toBe('1/2-1/2');
  });

  describe('rejections', () => {
    it.each([
      ['empty input', '', 'EMPTY'],
      ['whitespace only', '   \n\t ', 'EMPTY'],
      ['an illegal move', fixture('illegal-move.pgn'), 'INVALID_PGN'],
      ['plain text', 'hello world', 'INVALID_PGN'],
      ['two games', fixture('two-games.pgn'), 'INVALID_PGN'],
      ['a chess960 game', fixture('chess960.pgn'), 'UNSUPPORTED_VARIANT'],
      ['a game in progress', fixture('unfinished.pgn'), 'GAME_NOT_FINISHED'],
      ['headers without moves', '[Event "x"]\n[Result "1-0"]\n\n1-0', 'NO_MOVES'],
      ['oversized input', `1. e4 e5 ${' '.repeat(PGN_LIMITS.maxLength)}1-0`, 'TOO_LARGE'],
    ])('rejects %s', (_label, input, code) => {
      const result = parsePgn(input);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe(code);
        expect(result.error.message).not.toBe('');
      }
    });

    it('accepts an explicitly standard variant', () => {
      expect(parsePgn(`[Variant "Standard"]\n${fixture('checkmate.pgn')}`).ok).toBe(true);
    });
  });
});
