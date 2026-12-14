/** Chess.com distinguishes live and daily games; their numeric IDs are separate ID spaces. */
export type GameType = 'live' | 'daily';

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export type Color = 'w' | 'b';

export interface Player {
  username: string;
  /** Rating after the game, when the source provides one. */
  rating: number | null;
}

/** A completed game imported from an external source, before parsing. */
export interface ImportedGame {
  gameId: string;
  gameType: GameType;
  source: 'chess.com';
  url: string;
  white: Player;
  black: Player;
  result: GameResult;
  timeControl: string | null;
  /** Unix time in seconds. */
  endTime: number | null;
  pgn: string;
}

/** One played move (a ply) with the positions immediately before and after it. */
export interface ChessMove {
  /** 1-based half-move index. */
  ply: number;
  /** Full-move number as written in PGN. */
  moveNumber: number;
  color: Color;
  san: string;
  /** Long algebraic / UCI notation, e.g. "e2e4" or "e7e8q". */
  uci: string;
  fenBefore: string;
  fenAfter: string;
}

/** A validated, fully reconstructed game ready for analysis. */
export interface ParsedGame {
  headers: Readonly<Record<string, string>>;
  white: Player;
  black: Player;
  result: GameResult;
  startFen: string;
  finalFen: string;
  moves: ChessMove[];
}
