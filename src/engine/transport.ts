/**
 * Line-based channel to a UCI engine. Decouples the engine manager from how the
 * engine runs: a browser Web Worker in the app, a child process in Node tests.
 */
export interface EngineTransport {
  send(command: string): void;
  /** Registers the single listener for engine output lines. */
  onLine(listener: (line: string) => void): void;
  /** Registers the single listener for fatal engine errors (crash, failed load). */
  onError(listener: (error: Error) => void): void;
  /** Stops the engine immediately and releases its resources. */
  terminate(): void;
}

export type EngineTransportFactory = () => EngineTransport;
