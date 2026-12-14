import { describe, expect, it } from 'vitest';
import { parseUciLine } from '../../../src/engine/uci.ts';

// Lines below were captured from the vendored Stockfish 19 lite build on 2026-12-13.
describe('parseUciLine', () => {
  it('parses a MultiPV info line with a centipawn score', () => {
    const line =
      'info depth 10 seldepth 15 multipv 2 score cp 20 nodes 7682 nps 196974 hashfull 3 time 39 pv d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3 c7c5 c4d5 e6d5';

    expect(parseUciLine(line)).toEqual({
      type: 'info',
      info: {
        depth: 10,
        multipv: 2,
        score: { kind: 'cp', value: 20 },
        bound: 'exact',
        pv: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'g1f3', 'c7c5', 'c4d5', 'e6d5'],
        nodes: 7682,
        timeMs: 39,
      },
    });
  });

  it('parses a mate score', () => {
    const line =
      'info depth 8 seldepth 2 multipv 1 score mate 1 nodes 136 nps 136000 hashfull 0 time 1 pv a1a8';

    expect(parseUciLine(line)).toMatchObject({
      type: 'info',
      info: { depth: 8, multipv: 1, score: { kind: 'mate', value: 1 }, pv: ['a1a8'] },
    });
  });

  it('parses a negative mate score (side to move gets mated)', () => {
    expect(parseUciLine('info depth 12 score mate -3 pv e1e2 d8h4')).toMatchObject({
      info: { score: { kind: 'mate', value: -3 } },
    });
  });

  it('parses the terminal "mate 0" line without a PV', () => {
    expect(parseUciLine('info depth 0 score mate 0')).toEqual({
      type: 'info',
      info: { depth: 0, multipv: 1, score: { kind: 'mate', value: 0 }, bound: 'exact', pv: [] },
    });
  });

  it('defaults multipv to 1 when absent', () => {
    expect(parseUciLine('info depth 5 score cp -35 pv e7e5')).toMatchObject({
      info: { multipv: 1, score: { kind: 'cp', value: -35 } },
    });
  });

  it.each([
    ['lowerbound', 'lower'],
    ['upperbound', 'upper'],
  ])('reads a %s score bound', (token, bound) => {
    expect(
      parseUciLine(`info depth 14 multipv 1 score cp 41 ${token} nodes 10 pv e2e4`),
    ).toMatchObject({ info: { bound, score: { kind: 'cp', value: 41 } } });
  });

  it('reads the PV after a WDL triple', () => {
    expect(
      parseUciLine('info depth 9 score cp 30 wdl 120 850 30 nodes 5 pv g1f3 g8f6'),
    ).toMatchObject({ info: { score: { kind: 'cp', value: 30 }, pv: ['g1f3', 'g8f6'] } });
  });

  it('treats info lines without a score as non-evaluations', () => {
    expect(parseUciLine('info depth 3 currmove e2e4 currmovenumber 1')).toEqual({
      type: 'info',
      info: { depth: 3, multipv: 1, bound: 'exact', pv: [] },
    });
  });

  it('ignores info string messages', () => {
    expect(
      parseUciLine(
        'info string Network replica 1: Local memory. Shared memory not supported by the OS.',
      ),
    ).toEqual({ type: 'other' });
  });

  it.each([
    ['bestmove e2e4 ponder e7e5', { type: 'bestmove', move: 'e2e4', ponder: 'e7e5' }],
    ['bestmove a1a8', { type: 'bestmove', move: 'a1a8', ponder: null }],
    ['bestmove e7e8q', { type: 'bestmove', move: 'e7e8q', ponder: null }],
    ['bestmove (none)', { type: 'bestmove', move: null, ponder: null }],
  ])('parses %j', (line, expected) => {
    expect(parseUciLine(line)).toEqual(expected);
  });

  it.each([
    ['uciok', { type: 'uciok' }],
    ['readyok', { type: 'readyok' }],
    ['  readyok  ', { type: 'readyok' }],
    ['id name Stockfish 19 Lite WASM', { type: 'other' }],
    ['option name MultiPV type spin default 1 min 1 max 256', { type: 'other' }],
    ['', { type: 'other' }],
  ])('classifies %j', (line, expected) => {
    expect(parseUciLine(line)).toEqual(expected);
  });

  it.each([
    'info depth x score cp 10 pv e2e4',
    'info depth 10 score cp abc pv e2e4',
    'info depth 10 score banana 5 pv e2e4',
    'info depth 10 score mate pv e2e4',
    'info depth 10 multipv 0 score cp 5 pv e2e4',
    'bestmove',
    'bestmove xyz',
    'info depth 10 score cp 5 pv e2e4 zz99',
  ])('rejects malformed line %j', (line) => {
    expect(parseUciLine(line)).toEqual({ type: 'other' });
  });
});
