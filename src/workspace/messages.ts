// What the workspace window (src/frontend/workspace-window.ts) and the page in its sandboxed frame
// (src/workspace/boot.ts) say to each other. BackendMessage and FrontendMessage pass through unchanged.
import type { BackendCalls, BackendMessage, FrontendMessage, Snapshot } from '../shared/contract';

export type CallMethod = keyof BackendCalls;

export type ToFrame =
  /** Answers ws:ready. `page` is the page to open on, `clientId` marks the store writes made in this frame. */
  | { type: 'ws:init'; clientId: string; snapshot: Snapshot; page: string | null }
  | { type: 'ws:backend'; message: BackendMessage }
  | { type: 'ws:reply'; id: string; ok: true; value: unknown }
  | { type: 'ws:reply'; id: string; ok: false; error: string }
  /** Answered by ws:close or ws:stay. `force`: the chat is gone, so the page is not asked. */
  | { type: 'ws:close-request'; force: boolean };

export type FromFrame =
  /** The page's script runs and waits for ws:init. */
  | { type: 'ws:ready' }
  /** The workspace is on screen. */
  | { type: 'ws:open' }
  | { type: 'ws:failed'; error: string }
  | { type: 'ws:send'; message: FrontendMessage }
  | { type: 'ws:call'; id: string; method: CallMethod; args: unknown[] }
  | { type: 'ws:download'; name: string; mime: string; bytes: ArrayBuffer }
  | { type: 'ws:link'; url: string }
  | { type: 'ws:close' }
  | { type: 'ws:stay' };
