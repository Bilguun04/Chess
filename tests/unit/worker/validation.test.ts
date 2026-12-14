import { describe, expect, it } from 'vitest';
import {
  isValidChessComUsername,
  parseChessComGameUrl,
  parseImportRequest,
} from '../../../worker/validation.ts';

describe('parseChessComGameUrl', () => {
  it.each([
    ['https://www.chess.com/game/live/189560631320', 'live', '189560631320'],
    ['https://www.chess.com/game/daily/1034198172', 'daily', '1034198172'],
    ['https://chess.com/game/live/189560631320', 'live', '189560631320'],
    ['https://www.chess.com/analysis/game/live/189560631320', 'live', '189560631320'],
    ['https://www.chess.com/analysis/game/daily/1034198172', 'daily', '1034198172'],
    ['https://www.chess.com/live/game/189560631320', 'live', '189560631320'],
    ['https://www.chess.com/daily/game/1034198172', 'daily', '1034198172'],
    ['https://www.chess.com/game/live/189560631320/', 'live', '189560631320'],
    ['https://www.chess.com/game/live/189560631320?move=5', 'live', '189560631320'],
    ['https://www.chess.com/analysis/game/live/189560631320?tab=review#x', 'live', '189560631320'],
    ['https://WWW.CHESS.COM/game/live/189560631320', 'live', '189560631320'],
    ['  https://www.chess.com/game/live/189560631320  ', 'live', '189560631320'],
    ['www.chess.com/game/live/189560631320', 'live', '189560631320'],
    ['chess.com/game/daily/1034198172', 'daily', '1034198172'],
  ])('accepts %s', (input, gameType, gameId) => {
    expect(parseChessComGameUrl(input)).toEqual({ gameType, gameId });
  });

  it.each([
    ['empty string', ''],
    ['plain text', 'not a url'],
    ['http protocol', 'http://www.chess.com/game/live/189560631320'],
    ['javascript protocol', 'javascript:alert(1)//www.chess.com/game/live/1'],
    ['ftp protocol', 'ftp://www.chess.com/game/live/189560631320'],
    ['other host', 'https://lichess.org/game/live/189560631320'],
    ['lookalike host', 'https://www.chess.com.evil.example/game/live/189560631320'],
    ['subdomain', 'https://api.chess.com/game/live/189560631320'],
    ['host suffix', 'https://notchess.com/game/live/189560631320'],
    ['credentials', 'https://user:pass@www.chess.com/game/live/189560631320'],
    ['custom port', 'https://www.chess.com:8443/game/live/189560631320'],
    ['ip address', 'https://127.0.0.1/game/live/189560631320'],
    ['ambiguous game type', 'https://www.chess.com/game/189560631320'],
    ['unknown game type', 'https://www.chess.com/game/bullet/189560631320'],
    ['non-numeric id', 'https://www.chess.com/game/live/abc'],
    ['uuid id', 'https://www.chess.com/game/live/83145f16-f73a-11f1-9be8-d84f3601000f'],
    ['leading zero id', 'https://www.chess.com/game/live/0189560631320'],
    ['zero id', 'https://www.chess.com/game/live/0'],
    ['overlong id', 'https://www.chess.com/game/live/1234567890123456'],
    ['path traversal', 'https://www.chess.com/game/live/../../callback/live/game/1'],
    ['encoded traversal', 'https://www.chess.com/game/live/%2e%2e%2f1'],
    ['extra path segment', 'https://www.chess.com/game/live/189560631320/extra'],
    ['player page', 'https://www.chess.com/member/hikaru'],
    ['overlong input', `https://www.chess.com/game/live/1?q=${'a'.repeat(600)}`],
  ])('rejects %s', (_label, input) => {
    expect(parseChessComGameUrl(input)).toBeNull();
  });

  it.each([undefined, null, 42, {}, ['https://www.chess.com/game/live/1']])(
    'rejects non-string input %#',
    (input) => {
      expect(parseChessComGameUrl(input)).toBeNull();
    },
  );
});

describe('parseImportRequest', () => {
  it('returns the URL from a valid body', () => {
    expect(parseImportRequest({ url: 'https://www.chess.com/game/live/1' })).toEqual({
      url: 'https://www.chess.com/game/live/1',
    });
  });

  it.each([
    ['null', null],
    ['array', [{ url: 'x' }]],
    ['string', 'https://www.chess.com/game/live/1'],
    ['missing url', {}],
    ['non-string url', { url: 123 }],
  ])('rejects %s', (_label, body) => {
    expect(parseImportRequest(body)).toBeNull();
  });
});

describe('isValidChessComUsername', () => {
  it.each(['hikaru', 'Bilguun_04', 'some-player', 'abc'])('accepts %s', (name) => {
    expect(isValidChessComUsername(name)).toBe(true);
  });

  it.each(['', 'a b', '../etc', 'name/with/slash', 'name?x=1', 'é', 'a'.repeat(51), 'x%2F'])(
    'rejects %j',
    (name) => {
      expect(isValidChessComUsername(name)).toBe(false);
    },
  );
});
