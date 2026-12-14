import { createApp } from './app.ts';

// Wrapped so the runtime's fetch is always called with its own `this`.
export default createApp({ fetch: (input, init) => fetch(input, init) });
