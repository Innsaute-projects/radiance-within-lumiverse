// What the workspace window (src/frontend/workspace-window.ts) and the page in its sandboxed frame
// (src/workspace/boot.ts) say to each other. BackendMessage and FrontendMessage pass through unchanged.
import { scopeParts } from '#up/host-state.js';
import type { BackendCalls, BackendMessage, Core, FrontendMessage, Snapshot } from '../shared/contract';

/**
 * Whether a save of `key` is part of what a workspace of `scope` saves. A chat is saved without the settings it hands on
 * to new chats, unless they are everyone's or there is no chat (index.js, settled.setItem).
 */
export const savesMatter = (core: Pick<Core, 'sharing'>, key: string, scope: string): boolean =>
  key === scope || scopeParts(scope)?.[1] === 'home' || core.sharing();

/**
 * What the page in the frame can ask for. `continueChat` is answered by the window, which has the chat page
 * (src/frontend/next-chat.ts): the workspace with everything the replies said taken into its records, and how many
 * replies go along. Its result is the new chat's name.
 */
export type Calls = BackendCalls & { continueChat: { args: [unknown, number]; result: string } };
export type CallMethod = keyof Calls;
/** What only the chat page knows. Upstream's workspace reads both from it whenever it draws. */
export interface ChatPage {
  /** What the World State window finds beside the chat (host-buttons.js, dockRoom). */
  room: 'panel' | 'tab' | 'none' | 'covered';
  /** Which lines of dialogue were colored (native-dialogue.js, inspect). */
  dialogue: { assignment: string; index: number; color: string; before: string | null }[];
  /** Why the preset in use does not count, when it is made of [[tags]] (inchat/tags-preset.ts). */
  presetNote?: string | null;
}

/** A shipped preset as the Preset page's card and the token popover show it (release/version-store.js and engine-format.js). */
export interface PresetSummary {
  label: string;
  note: string;
  stats: { chars: number; tokens: number; sections: number };
  sizes: { core: number; planning: number; style: number };
}

export type ToFrame =
  /**
   * Answers ws:ready. `page` is the page to open on, `clientId` is the page's own: the store writes made in this frame
   * count as the page's.
   */
  | { type: 'ws:init'; clientId: string; snapshot: Snapshot; page: string | null; chatPage: ChatPage }
  | { type: 'ws:backend'; message: BackendMessage }
  | { type: 'ws:chat-page'; chatPage: ChatPage }
  | { type: 'ws:reply'; id: string; ok: true; value: unknown }
  | { type: 'ws:reply'; id: string; ok: false; error: string }
  /** Answered by ws:close or ws:stay. `force`: the chat is gone, so the page is not asked. */
  | { type: 'ws:close-request'; force: boolean };

export type FromFrame =
  /** The page's script runs and waits for ws:init. */
  | { type: 'ws:ready' }
  /** The page is drawn. */
  | { type: 'ws:open' }
  | { type: 'ws:failed'; error: string }
  | { type: 'ws:send'; message: FrontendMessage }
  | { type: 'ws:call'; id: string; method: CallMethod; args: unknown[] }
  | { type: 'ws:download'; name: string; mime: string; bytes: ArrayBuffer }
  | { type: 'ws:link'; url: string }
  | { type: 'ws:close' }
  | { type: 'ws:stay' };
