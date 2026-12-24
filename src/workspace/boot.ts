// Starts upstream's workspace page inside the sandboxed frame: waits for the snapshot, builds the core and the
// bridge over it, and only then runs ui/main.js, which reads the bridge while it loads.
import { createViewCore } from '../core/view-core';
import type { BackendMessage, ViewCore } from '../shared/contract';
import { createBridge, type WorkspaceBridge } from './bridge';
import type { CallMethod, FromFrame, ToFrame } from './messages';
import { installSandboxHelpers } from './sandbox';

declare global {
  interface Window {
    /** Lumiverse puts this into every sandbox frame. */
    spindleSandbox: { postMessage(payload: unknown): void; onMessage(handler: (payload: unknown) => void): () => void };
    /** Read by the patched main.js (scripts/patches.ts). */
    radianceWorkspace?: { bridge: unknown; page: string | null; cat: string };
  }
}

/** The sidebar's picture as a data: address, put into the page by scripts/build-workspace.ts. */
declare const RADIANCE_CAT: string;

const CALL_TIMEOUT = 60_000;

const post = (message: FromFrame) => window.spindleSandbox.postMessage(message);
const waiting = new Map<string, { resolve(value: any): void; reject(error: Error): void; timer: number }>();
let calls = 0;

function call(method: CallMethod, ...args: unknown[]): Promise<any> {
  const id = `ws-${++calls}`;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => { waiting.delete(id); reject(new Error('Lumiverse did not answer. Try again in a moment.')); }, CALL_TIMEOUT);
    waiting.set(id, { resolve, reject, timer });
    post({ type: 'ws:call', id, method, args });
  });
}

let core: ViewCore | null = null;
let workspace: WorkspaceBridge | null = null;
/** Set once main.js has read the workspace. Messages that come before wait, so that it starts from one state. */
let running = false;
const early: BackendMessage[] = [];
/** A message was missed and a new snapshot is asked for. */
let resyncing = false;

// The card that offers to rescue an unreadable save stands in the same place as the pages, and drawing a page
// would wipe it away with its buttons.
const storyUpdated = () => { if (running && document.querySelector('#app > .app-shell')) window.dispatchEvent(new Event('radiance-story-updated')); };

function requestClose(force = false): void {
  // Upstream's page asks first when an editor holds unsaved changes or the last save failed.
  if (!force && running && !window.dispatchEvent(new Event('radiance-before-close', { cancelable: true }))) post({ type: 'ws:stay' });
  else post({ type: 'ws:close' });
}

/** Presses the page's own Save button, wherever the page is. */
function pressSave(): void {
  const button = document.createElement('button');
  button.dataset.action = 'save';
  button.hidden = true;
  document.body.append(button);
  button.click();
  button.remove();
}

function receive(message: BackendMessage): void {
  if (!workspace || !core) return;
  const result = workspace.receive(message);
  if (result === 'ignored') return;
  if (message.type === 'rw:snapshot') resyncing = false;
  if (result === 'gap') {
    if (!resyncing) post({ type: 'ws:send', message: { type: 'rw:hello', clientId, chatId: core.snapshot.context.chatId } });
    resyncing = true;
    return;
  }
  // A save made here was refused because another window saved first. The page takes it for saved, so it is made
  // to save again: that fails as upstream's own check does, and it says that a newer workspace exists, keeps
  // what was typed and offers the export.
  if (message.type === 'rw:store-conflict' && message.origin === clientId && workspace.outdated()) pressSave();
  const own = message.type === 'rw:store' && message.origin === clientId;
  if (!own && message.type !== 'rw:store-conflict') storyUpdated();
  if (message.type === 'rw:context' || message.type === 'rw:snapshot' || (message.type === 'rw:generating' && !message.generating)) void workspace.refreshStatus();
}

let clientId = '';
async function start(message: Extract<ToFrame, { type: 'ws:init' }>): Promise<void> {
  clientId = message.clientId;
  core = createViewCore(message.snapshot, { clientId, send: sent => post({ type: 'ws:send', message: sent }) });
  workspace = createBridge(core, { call: call as any, close: () => requestClose(), storyUpdated });
  // The page draws its sidebar anew all the time; a blob keeps the long address out of its text.
  const cat = URL.createObjectURL(dataBlob(RADIANCE_CAT));
  window.radianceWorkspace = { bridge: workspace.bridge, page: message.page, cat };
  await import('#up/ui/main.js');
  running = true;
  post({ type: 'ws:open' });
  for (const missed of early.splice(0)) receive(missed);
  void workspace.refreshStatus();
}

function dataBlob(address: string): Blob {
  const [head = '', body = ''] = address.split(',');
  return new Blob([Uint8Array.from(atob(body), letter => letter.charCodeAt(0))], { type: /^data:([^;]+)/.exec(head)?.[1] });
}

window.spindleSandbox.onMessage(payload => {
  const message = payload as ToFrame;
  // Lumiverse swallows what is thrown in here, so it is said now.
  try {
    if (message?.type === 'ws:init') {
      if (!core) start(message).catch(failed);
    } else if (message?.type === 'ws:backend') {
      if (running) receive(message.message); else early.push(message.message);
    } else if (message?.type === 'ws:reply') {
      const call = waiting.get(message.id);
      if (!call) return;
      waiting.delete(message.id);
      clearTimeout(call.timer);
      if (message.ok) call.resolve(message.value); else call.reject(new Error(message.error));
    } else if (message?.type === 'ws:close-request') requestClose(message.force);
  } catch (error) { console.error('[Radiance Within] The workspace could not take in a message.', error); }
});

function failed(error: unknown): void {
  console.error('[Radiance Within] The workspace could not open.', error);
  post({ type: 'ws:failed', error: error instanceof Error ? error.message : String(error) });
}

installSandboxHelpers({
  download: (name, mime, bytes) => post({ type: 'ws:download', name, mime, bytes }),
  link: url => post({ type: 'ws:link', url }),
});

// Keys pressed in here never reach the page around the frame, so Escape is passed on when nothing in the
// workspace has a use for it. In a field it only means "stop typing".
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return;
  if (document.querySelector('dialog[open]')) return;
  if ((event.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  requestClose();
});

post({ type: 'ws:ready' });
