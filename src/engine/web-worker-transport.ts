import type { EngineTransport } from './transport.ts';

/** Runs the engine script as a classic Web Worker (the Stockfish build is not an ES module). */
export function createWebWorkerTransport(scriptUrl: string): EngineTransport {
  const worker = new Worker(scriptUrl);
  let lineListener: (line: string) => void = () => undefined;
  let errorListener: (error: Error) => void = () => undefined;

  worker.onmessage = (event: MessageEvent<unknown>) => {
    // The engine posts one UCI line per message; non-string messages are ignored.
    if (typeof event.data !== 'string') return;
    for (const line of event.data.split('\n')) lineListener(line);
  };
  worker.onerror = (event: ErrorEvent) => {
    event.preventDefault();
    errorListener(new Error(event.message || 'The chess engine failed to load.'));
  };

  return {
    send: (command) => {
      worker.postMessage(command);
    },
    onLine: (listener) => {
      lineListener = listener;
    },
    onError: (listener) => {
      errorListener = listener;
    },
    terminate: () => {
      worker.terminate();
    },
  };
}
