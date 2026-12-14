import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { importGameFromUrl, type ImportGameOptions } from '../services/game.service.ts';
import type { ParsedGame } from '../types/chess.ts';
import { parsePgn } from '../utils/pgn.ts';

interface HomeProps {
  onGame: (game: ParsedGame) => void;
  /** For tests: replaces the network call. */
  fetch?: ImportGameOptions['fetch'];
}

const EXAMPLE_URL = 'https://www.chess.com/game/live/123456789';

export function Home({ onGame, fetch }: HomeProps) {
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [showPgn, setShowPgn] = useState(false);
  const [pgn, setPgn] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const urlId = useId();
  const pgnId = useId();

  useEffect(
    () => () => {
      controllerRef.current?.abort();
    },
    [],
  );

  const submitUrl = async (event: SyntheticEvent) => {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setUrlError('Paste a Chess.com game link to analyze.');
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setUrlError(null);
    setImporting(true);

    const result = await importGameFromUrl(trimmed, {
      signal: controller.signal,
      ...(fetch ? { fetch } : {}),
    });
    if (controller.signal.aborted) return;
    setImporting(false);

    if (!result.ok) {
      setUrlError(result.error.message);
      return;
    }
    const parsed = parsePgn(result.game.pgn);
    if (!parsed.ok) {
      setUrlError(`The imported game could not be read: ${parsed.error.message}`);
      return;
    }
    onGame(parsed.game);
  };

  const submitPgn = (event: SyntheticEvent) => {
    event.preventDefault();
    const parsed = parsePgn(pgn);
    if (!parsed.ok) {
      setPgnError(parsed.error.message);
      return;
    }
    setPgnError(null);
    onGame(parsed.game);
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-8 px-4 py-10">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Chess Analyzer</h1>
        <p className="text-lg text-stone-700">
          Paste your chess game. Get a full engine review: move ratings, accuracy and the best moves
          you missed.
        </p>
        <p className="text-sm font-medium text-emerald-800">
          Free and unlimited. No account or registration required.
        </p>
      </header>

      <form onSubmit={(event) => void submitUrl(event)} noValidate className="space-y-2">
        <label htmlFor={urlId} className="block text-sm font-semibold">
          Chess.com game link
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={urlId}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={EXAMPLE_URL}
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
            }}
            aria-invalid={urlError !== null}
            aria-describedby={urlError ? `${urlId}-error` : undefined}
            className="min-w-0 flex-1 rounded-md border border-stone-300 bg-white px-3 py-2.5 text-base shadow-sm"
          />
          <button
            type="submit"
            disabled={importing}
            className="rounded-md bg-stone-900 px-5 py-2.5 font-semibold text-white hover:bg-stone-700 disabled:opacity-60"
          >
            {importing ? 'Importing…' : 'Analyze'}
          </button>
        </div>
        {urlError && (
          <p id={`${urlId}-error`} role="alert" className="text-sm text-red-700">
            {urlError}
          </p>
        )}
        <p className="text-xs text-stone-600">Only completed games can be analyzed.</p>
      </form>

      <section className="space-y-2">
        <button
          type="button"
          aria-expanded={showPgn}
          aria-controls={pgnId}
          onClick={() => {
            setShowPgn((open) => !open);
          }}
          className="text-sm font-semibold text-cyan-800 underline underline-offset-2"
        >
          {showPgn ? 'Hide PGN input' : 'Or paste a PGN instead'}
        </button>
        {showPgn && (
          <form id={pgnId} onSubmit={submitPgn} noValidate className="space-y-2">
            <label htmlFor={`${pgnId}-text`} className="block text-sm font-semibold">
              PGN
            </label>
            <textarea
              id={`${pgnId}-text`}
              rows={6}
              spellCheck={false}
              value={pgn}
              onChange={(event) => {
                setPgn(event.target.value);
              }}
              placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'}
              aria-invalid={pgnError !== null}
              aria-describedby={pgnError ? `${pgnId}-error` : undefined}
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 font-mono text-sm shadow-sm"
            />
            {pgnError && (
              <p id={`${pgnId}-error`} role="alert" className="text-sm text-red-700">
                {pgnError}
              </p>
            )}
            <button
              type="submit"
              className="rounded-md bg-stone-900 px-5 py-2.5 font-semibold text-white hover:bg-stone-700"
            >
              Analyze PGN
            </button>
          </form>
        )}
      </section>

      <p className="text-xs text-stone-600">
        The Stockfish chess engine runs in your browser, so your games are analyzed on your own
        device. Move ratings and accuracy are this site&apos;s own estimates, not Chess.com&apos;s.{' '}
        <a href="/third-party-notices.txt" className="underline underline-offset-2">
          Open-source licenses
        </a>
      </p>
    </main>
  );
}
