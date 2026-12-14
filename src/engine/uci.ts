/**
 * Parser for the subset of UCI engine output this app needs.
 * Reference: the UCI protocol description shipped with Stockfish.
 */
import type { EngineScore, ScoreBound } from '../types/analysis.ts';

export interface UciInfo {
  depth?: number;
  /** 1-based MultiPV rank; UCI omits it when MultiPV is 1. */
  multipv: number;
  /** Absent for info lines that are not evaluations (e.g. currmove updates). */
  score?: EngineScore;
  bound: ScoreBound;
  pv: string[];
  nodes?: number;
  timeMs?: number;
}

export type UciMessage =
  | { type: 'uciok' }
  | { type: 'readyok' }
  | { type: 'bestmove'; move: string | null; ponder: string | null }
  | { type: 'info'; info: UciInfo }
  | { type: 'other' };

const OTHER: UciMessage = { type: 'other' };

/** A move in UCI long algebraic notation, e.g. e2e4 or e7e8q. */
const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** Info keys followed by exactly one numeric value that this parser skips. */
const SKIPPED_NUMERIC_KEYS = new Set([
  'seldepth',
  'nps',
  'hashfull',
  'tbhits',
  'currmovenumber',
  'cpuload',
  'sbhits',
]);

export function parseUciLine(raw: string): UciMessage {
  const tokens = raw.trim().split(/\s+/);
  switch (tokens[0]) {
    case 'uciok':
      return { type: 'uciok' };
    case 'readyok':
      return { type: 'readyok' };
    case 'bestmove':
      return parseBestMove(tokens);
    case 'info':
      return parseInfo(tokens);
    default:
      return OTHER;
  }
}

function parseBestMove(tokens: string[]): UciMessage {
  const move = tokens[1];
  if (move === '(none)') return { type: 'bestmove', move: null, ponder: null };
  if (move === undefined || !UCI_MOVE.test(move)) return OTHER;
  const ponder = tokens[2] === 'ponder' && tokens[3] && UCI_MOVE.test(tokens[3]) ? tokens[3] : null;
  return { type: 'bestmove', move, ponder };
}

function parseInfo(tokens: string[]): UciMessage {
  const info: UciInfo = { multipv: 1, bound: 'exact', pv: [] };
  let i = 1;

  while (i < tokens.length) {
    const key = tokens[i];
    switch (key) {
      case 'string':
        // Free-form engine text; never an evaluation.
        return OTHER;
      case 'depth':
      case 'multipv':
      case 'nodes':
      case 'time': {
        const value = parseInteger(tokens[i + 1]);
        if (value === null || value < 0) return OTHER;
        if (key === 'depth') info.depth = value;
        else if (key === 'nodes') info.nodes = value;
        else if (key === 'time') info.timeMs = value;
        else if (value === 0) return OTHER;
        else info.multipv = value;
        i += 2;
        break;
      }
      case 'score': {
        const kind = tokens[i + 1];
        const value = parseInteger(tokens[i + 2]);
        if ((kind !== 'cp' && kind !== 'mate') || value === null) return OTHER;
        info.score = { kind, value };
        i += 3;
        if (tokens[i] === 'lowerbound' || tokens[i] === 'upperbound') {
          info.bound = tokens[i] === 'lowerbound' ? 'lower' : 'upper';
          i += 1;
        }
        break;
      }
      case 'wdl':
        i += 4;
        break;
      case 'currmove':
        i += 2;
        break;
      case 'pv': {
        const moves = tokens.slice(i + 1);
        if (!moves.every((move) => UCI_MOVE.test(move))) return OTHER;
        info.pv = moves;
        i = tokens.length;
        break;
      }
      default:
        // Skip known numeric keys; ignore unknown tokens rather than failing.
        i += key !== undefined && SKIPPED_NUMERIC_KEYS.has(key) ? 2 : 1;
    }
  }

  return { type: 'info', info };
}

function parseInteger(token: string | undefined): number | null {
  if (token === undefined || !/^-?\d+$/.test(token)) return null;
  return Number(token);
}
