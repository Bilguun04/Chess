/**
 * Synthetic Chess.com responses, shaped like real responses observed on 2026-12-13
 * (usernames and games are made up). Only the fields the importer reads are kept,
 * plus a few unrelated ones to make sure extra data is ignored.
 */

export const LIVE_GAME_ID = '100000000001';
export const LIVE_GAME_URL = `https://www.chess.com/game/live/${LIVE_GAME_ID}`;
/** 2026-12-13T21:20:19Z */
export const LIVE_GAME_END_TIME = 1797196819;

export const SAMPLE_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.13"]
[Round "-"]
[White "AlphaPlayer"]
[Black "beta_player"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1520"]
[TimeControl "600"]
[Termination "AlphaPlayer won by checkmate"]
[Link "https://www.chess.com/game/live/${LIVE_GAME_ID}"]

1. e4 {[%clk 0:09:58.9]} 1... e5 {[%clk 0:09:58.8]} 2. Qh5 {[%clk 0:09:58]} 2... Nc6 {[%clk 0:09:57.9]} 3. Bc4 {[%clk 0:09:57.5]} 3... Nf6 {[%clk 0:09:57.3]} 4. Qxf7# {[%clk 0:09:56.5]} 1-0
`;

interface CallbackOverrides {
  isFinished?: unknown;
  endTime?: unknown;
  white?: unknown;
  black?: unknown;
}

export function callbackResponse(overrides: CallbackOverrides = {}): unknown {
  return {
    game: {
      id: Number(LIVE_GAME_ID),
      isFinished: 'isFinished' in overrides ? overrides.isFinished : true,
      endTime: 'endTime' in overrides ? overrides.endTime : LIVE_GAME_END_TIME,
      isLiveGame: true,
      moveList: 'mC0KgvZJ',
      pgnHeaders: {
        Event: 'Live Chess',
        White: 'white' in overrides ? overrides.white : 'AlphaPlayer',
        Black: 'black' in overrides ? overrides.black : 'beta_player',
        Result: '1-0',
      },
    },
    players: { top: { username: 'beta_player' }, bottom: { username: 'AlphaPlayer' } },
  };
}

interface ArchiveGameOverrides {
  url?: string;
  pgn?: unknown;
  rules?: unknown;
  whiteRating?: unknown;
}

export function archiveGame(overrides: ArchiveGameOverrides = {}): Record<string, unknown> {
  return {
    url: overrides.url ?? LIVE_GAME_URL,
    pgn: 'pgn' in overrides ? overrides.pgn : SAMPLE_PGN,
    time_control: '600',
    end_time: LIVE_GAME_END_TIME,
    rated: true,
    time_class: 'rapid',
    rules: 'rules' in overrides ? overrides.rules : 'chess',
    white: {
      rating: 'whiteRating' in overrides ? overrides.whiteRating : 1500,
      result: 'win',
      '@id': 'https://api.chess.com/pub/player/alphaplayer',
      username: 'AlphaPlayer',
    },
    black: {
      rating: 1520,
      result: 'checkmated',
      '@id': 'https://api.chess.com/pub/player/beta_player',
      username: 'beta_player',
    },
  };
}

export function archiveResponse(games: unknown[]): unknown {
  return { games };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
