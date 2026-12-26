// Starts upstream's workspace page inside the sandboxed frame: waits for the snapshot, builds the core and the
// bridge over it, and only then runs ui/main.js, which reads the bridge while it loads.
import { setEngineSizes } from '#up/ui/engine-sizes.js';
import { createViewCore } from '../core/view-core';
import type { BackendMessage, ViewCore } from '../shared/contract';
import { tagsPresetNote } from '../shared/tags-preset';
import { createBridge, type WorkspaceBridge } from './bridge';
import { draw } from './draw';
import type { CallMethod, ChatPage, FromFrame, PresetSummary, ToFrame } from './messages';
import { installSandboxHelpers } from './sandbox';

declare global {
  interface Window {
    /** Lumiverse puts this into every sandbox frame. */
    spindleSandbox: { postMessage(payload: unknown): void; onMessage(handler: (payload: unknown) => void): () => void };
    /** Read by the patched main.js and story-panels.js (scripts/patches.ts). */
    radianceWorkspace?: { bridge: unknown; page: string | null; cat: string; presets(inUse: string | undefined): unknown[]; presetNote(): string | null; draw: typeof draw };
  }
}

// Put into the page by scripts/build-workspace.ts.
/** The sidebar's picture as a data: address. */
declare const RADIANCE_CAT: string;
/** Files upstream's page links to, by address: gzip, in base64. */
declare const RADIANCE_FILES: Record<string, string>;
/** The shipped presets, the default first. */
declare const RADIANCE_PRESETS: PresetSummary[];

const CALL_TIMEOUT = 60_000;
/** Upstream story-runtime-requests.js: where it notes what became of a requested update. */
const RECEIPTS = 'radiance-within:hud-receipt:';

const post = (message: FromFrame) => window.spindleSandbox.postMessage(message);
const waiting = new Map<string, { resolve(value: any): void; reject(error: Error): void; timer: number | undefined }>();
let calls = 0;

function call(method: CallMethod, ...args: unknown[]): Promise<any> {
  const id = `ws-${++calls}`;
  return new Promise((resolve, reject) => {
    // continueChat ends by itself, as each of its steps has a limit (src/frontend/next-chat.ts). Giving up here would
    // tell of a failure while the new chat is still being made.
    const timer = method === 'continueChat' ? undefined : window.setTimeout(() => { waiting.delete(id); reject(new Error('Lumiverse did not answer. Try again in a moment.')); }, CALL_TIMEOUT);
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
let chatPage: ChatPage = { room: 'none', dialogue: [] };

const redraw = () => { window.dispatchEvent(new Event('radiance-story-updated')); };
/** notifyFrame of upstream index.js, which tells a page without a chat nothing. */
const storyUpdated = () => { if (running && !workspace?.home) redraw(); };
// Upstream has these answers before it draws. Its card about an unreadable save stands where the pages do, and
// drawing a page because one of them comes late would wipe it away.
// With another preset the page first asks whether that one was edited, and then draws itself (scripts/patches.ts).
const statusChanged = (preset = false) => {
  if (!running || !document.querySelector('#app > .app-shell')) return;
  if (preset) window.dispatchEvent(new Event('radiance-preset-changed')); else redraw();
};

/** What builtinSummaries() of ui/dev-mode.js answers, for the preset in use instead of Dev mode's version in use. */
const presets = (inUse: string | undefined) => RADIANCE_PRESETS.map(preset => ({ ...preset, active: preset.label === inUse }));
/** The token popover measures the preset in use, as Dev mode has it measure its version; with another preset, the default. */
function measure(): void {
  const name = core?.snapshot.context.presetName;
  setEngineSizes((RADIANCE_PRESETS.find(preset => preset.label === name) ?? RADIANCE_PRESETS[0]!).sizes);
}

function requestClose(force = false): void {
  // Upstream's page asks first when an editor holds unsaved changes or the last save failed.
  if (!force && running && !window.dispatchEvent(new Event('radiance-before-close', { cancelable: true }))) post({ type: 'ws:stay' });
  else post({ type: 'ws:close' });
}

/** Presses the page's own Save button, wherever the page is, so that upstream's code finds out for itself. */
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
  if (message.type === 'rw:snapshot' || message.type === 'rw:context') measure();
  switch (message.type) {
    // What index.js calls notifyFrame for: the chat's messages, the end of a reply, and the receipts of what the
    // workspace asked for.
    case 'rw:messages': storyUpdated(); break;
    case 'rw:generating': if (!message.generating) { storyUpdated(); void workspace.refreshStatus(); } break;
    case 'rw:snapshot': storyUpdated(); void workspace.refreshStatus(); break;
    case 'rw:context': case 'rw:updated': void workspace.refreshStatus(); break;
    case 'rw:store':
      if (message.origin !== clientId && message.entries.some(entry => entry.key.startsWith(RECEIPTS))) storyUpdated();
      // It can be written again. What this page could not save meanwhile is saved now.
      if (message.saved && message.entries.some(entry => workspace!.storeWorks(entry.key)) && document.querySelector('.save-state.dirty')) pressSave();
      break;
    // In SillyTavern a save works or fails at once. Here the page has taken it for saved by the time the answer
    // comes, so it is made to save again, which fails in upstream's own way: it says why, keeps what was typed
    // and offers the export. First: another window saved before this one.
    case 'rw:store-conflict': if (message.origin === clientId && workspace.outdated()) pressSave(); break;
    // Second: the backend could not write it. Somebody else's failed save only makes the next one here fail.
    case 'rw:store-failed': if (workspace.storeFailed(message.key) && message.origin === clientId) pressSave(); break;
  }
}

let clientId = '';
async function start(message: Extract<ToFrame, { type: 'ws:init' }>): Promise<void> {
  clientId = message.clientId;
  core = createViewCore(message.snapshot, { clientId, send: sent => post({ type: 'ws:send', message: sent }), onUpdate: storyUpdated });
  chatPage = message.chatPage;
  // Without a bridge the page says itself that the workspace could not be opened.
  try { workspace = createBridge(core, { call: call as any, close: () => requestClose(), chatPage: () => chatPage, storyUpdated, statusChanged }); }
  catch (error) { console.error('[Radiance Within] The workspace has no chat to work on.', error); }
  // The page draws its sidebar anew all the time; a blob keeps the long address out of its text.
  const cat = URL.createObjectURL(new Blob([fromBase64(RADIANCE_CAT.split(',')[1]!)], { type: 'image/webp' }));
  window.radianceWorkspace = { bridge: workspace?.bridge, page: message.page, cat, presets, presetNote: () => tagsPresetNote(core?.snapshot.context, chatPage.megumin === true), draw };
  measure();
  await import('#up/ui/main.js');
  running = true;
  post({ type: 'ws:open' });
  for (const missed of early.splice(0)) receive(missed);
  void workspace?.refreshStatus();
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
/** A file that lies beside upstream's page and travels inside this one. */
function fileAt(address: string): Promise<ArrayBuffer> | null {
  const packed = RADIANCE_FILES[address];
  return packed ? new Response(new Blob([fromBase64(packed)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null;
}

window.spindleSandbox.onMessage(payload => {
  const message = payload as ToFrame;
  // Lumiverse swallows what is thrown in here, so it is said now.
  try {
    if (message?.type === 'ws:init') {
      if (!core) start(message).catch(cannotStart);
    } else if (message?.type === 'ws:backend') {
      if (running) receive(message.message); else early.push(message.message);
    } else if (message?.type === 'ws:reply') {
      const call = waiting.get(message.id);
      if (!call) return;
      waiting.delete(message.id);
      clearTimeout(call.timer);
      if (message.ok) call.resolve(message.value); else call.reject(new Error(message.error));
    } else if (message?.type === 'ws:chat-page') {
      const before = chatPage;
      chatPage = message.chatPage;
      // Upstream's page looks for the room again when its window changes size, and draws itself if it is another one.
      if (chatPage.room !== before.room) window.dispatchEvent(new Event('resize'));
      if (JSON.stringify(chatPage.dialogue) !== JSON.stringify(before.dialogue) || chatPage.megumin !== before.megumin && core?.snapshot.context.presetTags) statusChanged();
    } else if (message?.type === 'ws:close-request') requestClose(message.force);
  } catch (error) { console.error('[Radiance Within] The workspace could not take in a message.', error); }
});

function cannotStart(error: unknown): void {
  console.error('[Radiance Within] The workspace could not open.', error);
  post({ type: 'ws:failed', error: error instanceof Error ? error.message : String(error) });
}

installSandboxHelpers({
  fileAt,
  download: (name, mime, bytes) => post({ type: 'ws:download', name, mime, bytes }),
  link: url => post({ type: 'ws:link', url }),
});

post({ type: 'ws:ready' });
