// Web Worker entry, imported as './worker?worker&inline': its code travels inside the page. As a file of its own it
// was gone after each release, and a page opened before it answered "worker error" to every search.
// The protocol (and the cancel semantics) lives in worker-handler.ts.
import { handleMessage, type InMsg, type OutMsg } from './worker-handler';

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<InMsg>) => void) | null;
  postMessage: (m: OutMsg) => void;
};
ctx.onmessage = (e) => { void handleMessage(e.data, (m) => ctx.postMessage(m)); };
