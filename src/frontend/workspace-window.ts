// The workspace window. This is upstream index.js (openEditor, addFrame, dismiss, changedOwner): the same dialog
// with the same words, focus and tab lock. Different is what Lumiverse forces:
//  - The page runs in a sandboxed frame that cannot be called, so what upstream does by a function call goes by
//    message: starting it, asking whether it may close, reading and saving. The frame has its own core
//    (src/workspace), and this side passes the backend's messages on and does what a sandbox may not: save files,
//    open links, select a preset.
//  - An extension gets a place on the page from Lumiverse, here a modal. The dialog stands in it and covers it.
import type { SpindleFrontendContext, SpindleSandboxFrameHandle } from 'lumiverse-spindle-types';
import { FULL_SCREEN } from '#up/host-buttons.js';
import hostCss from '#up/host.css' with { type: 'text' };
import type { BackendMessage, RadianceClient } from '../shared/contract';
import { savesMatter, type ChatPage, type FromFrame, type ToFrame } from '../workspace/messages';
import { inspectDialogue } from './inchat/dialogue';
import { dockRoom } from './inchat/dock-room';
import { continueChat } from './next-chat';
import { meguminRunning } from './inchat/megumin';
import { boundPresetGoesFirst, presetInUse, presetWorked, useRadiancePreset, type UsePresetOptions } from './inchat/use-preset';

const TITLE = 'Radiance Within';
const UNABLE = 'Unable to open the workspace. Check the host version and the active chat.';
const OPENING = 'Opening workspace…';
const NOT_LOADED = 'The workspace could not load. Check that Lumiverse is still running, then close this window and open it again.';
/** How long the backend may take for the first snapshot before the window says that it cannot open. */
const START_LIMIT = 20_000;
/** How long the page may take to answer whether it can be closed. */
const CLOSE_LIMIT = 3_000;
/** How long a chat change waits for saves that are on their way out of the frame. */
const LEAVE_LIMIT = 1_000;
/** How long a save may go unconfirmed before the window says so. */
const SAVE_LIMIT = 10_000;
const UNCONFIRMED = 'Lumiverse has not confirmed your latest changes yet';

// Upstream's own rules for the dialog stand in host.css. What follows is what SillyTavern's page gives it, and
// Lumiverse's "UI scale", which also zooms lengths that are measured from the screen.
const CSS = `${hostCss}
*, ::before, ::after { box-sizing: border-box; }
.menu_button { cursor: pointer; }
#radiance-within-dialog { width: min(96vw / var(--lumiverse-ui-scale, 1), 1580px); height: min(94dvh / var(--lumiverse-ui-scale, 1), 1200px); }
#radiance-within-dialog iframe { height: auto !important; background: #101e30 !important; }
/* A phone, upright or on its side, by host.css's own sizes: its rule for them stands before the one above, which would
   win. Its padding for a phone's notch and status bar, under which Lumiverse draws, counts as it is. */
@media ${FULL_SCREEN} {
  #radiance-within-dialog { width: 100%; height: calc(100dvh / var(--lumiverse-ui-scale, 1)); }
}`;

export interface WorkspaceWindow { close(): void }

let current: (WorkspaceWindow & { shows(key: string): boolean }) | null = null;
/** Whether the workspace on the page says itself what becomes of a save of `key`, for what only a closed one leaves unsaid. */
export const workspaceShows = (key: string): boolean => current?.shows(key) === true;
/** Whether the workspace is open or opening. */
export const workspaceOpen = (): boolean => current !== null;
/** Each opening asks under a name of its own, or the backend would take it for the last one said again. */
let openings = 0;

/**
 * Opens the workspace on `page` (a page id of upstream's, such as "bonds"), or on the page last used. Does
 * nothing while it is open. On close the focus goes back to `from`, or to what has it now.
 */
export function openWorkspace(ctx: SpindleFrontendContext, client: RadianceClient, page?: string, from?: HTMLElement | null): WorkspaceWindow {
  if (current) return current;

  const returnTo = from ?? focused();
  // The page's: its writes count as the page's, which keeps them when this window is gone.
  const clientId = client.clientId;
  // `persistent` leaves out the modal's own close button and backdrop click, which ask nobody.
  const modal = ctx.ui.showModal({ title: TITLE, persistent: true });
  // Neither Lumiverse's styles nor a theme's reach into this.
  const inside = modal.root.attachShadow({ mode: 'open' });

  const dialog = document.createElement('dialog');
  dialog.id = 'radiance-within-dialog';
  dialog.setAttribute('aria-label', TITLE);
  const header = document.createElement('header');
  const status = document.createElement('span');
  status.id = 'radiance-within-status';
  status.setAttribute('role', 'status');
  status.textContent = OPENING;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'menu_button';
  close.textContent = 'Close';
  close.addEventListener('click', () => dismiss());
  header.append(status, close);
  dialog.append(header);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  // During a reply Lumiverse takes Esc for itself, to stop the reply, and the dialog would never hear of it.
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
  // Chrome can close a modal dialog on a repeated Esc without a cancel event; tidy up then.
  dialog.addEventListener('close', () => dismiss(true));
  const style = document.createElement('style');
  style.textContent = CSS;
  inside.append(style, dialog);

  let frame: SpindleSandboxFrameHandle | null = null;
  /** The key of the workspace on screen. Undefined while the first snapshot is on its way. */
  let scope: string | null | undefined;
  /** The page has its snapshot, so what comes from the backend goes to it as well. */
  let relaying = false;
  /** The page is drawn and can be asked whether it may close. */
  let running = false;
  let leaving = false, closed = false, unanswered = false;
  /** The page is through with closing, and only the last saves are waited for. */
  let closing = false;
  /** What had the focus when that began. */
  let had: HTMLElement | null = null;
  /** Sharing as last seen: between two chats there is no core to ask. */
  let shared = false;
  let told = '';
  let releaseLock: (() => void) | null = null;
  let closeTimer = 0, saveTimer = 0, looking = 0;
  const abort = new AbortController();
  const cleanups: (() => void)[] = [];

  const toFrame = (message: ToFrame) => frame?.postMessage(message);
  const scopeNow = () => client.core?.workspaceScope() ?? null;
  const matters = (key: string) => !!scope && savesMatter(client.core ?? { sharing: () => shared }, key, scope);

  function firstSnapshot(): Promise<void> {
    if (client.core) return Promise.resolve();
    return new Promise(resolve => {
      const timer = window.setTimeout(() => { status.textContent = UNABLE; }, START_LIMIT);
      const stop = client.onChange(() => { if (client.core) { done(); resolve(); } });
      const done = () => { clearTimeout(timer); stop(); };
      cleanups.push(done);
    });
  }

  async function open(): Promise<void> {
    await firstSnapshot();
    if (closed) return;
    scope = scopeNow();
    shared = client.core?.sharing() === true;
    if (!scope) { status.textContent = 'Open a Lumiverse chat with an active persona to use this workspace.'; return; }
    if (!navigator.locks?.request) { await addFrame(); return; }
    await navigator.locks.request(scope, { ifAvailable: true }, async lock => {
      if (closed || scope !== scopeNow()) return;
      if (!lock) {
        status.textContent = 'This workspace is open in another tab. Close it there and reopen here.';
        return;
      }
      const held = new Promise<void>(resolve => { releaseLock = resolve; });
      await addFrame();
      await held;
    });
  }

  // Upstream's addFrame forgets what an unsaved chat runs on, so that the workspace opens with the settings of now.
  // The backend keeps that text, so it is asked, and the frame gets the answer with the snapshot. Only the answer to
  // this question will do, and the page is not opened without it: it would change under the open page. A question can
  // be lost, with the line or a restart. Any other snapshot shows that the backend is heard again, so it is asked once
  // more. Not by a timer: on a slow line that would only put copies behind the first.
  function startFromNow(): Promise<void> {
    const core = client.core, current = core?.currentScope();
    if (!core || !current || core.rawStorage.getItem(current) !== null) return Promise.resolve();
    const ask = `${clientId}:open-${++openings}`, chatId = core.snapshot.context.chatId;
    const question = () => client.send({ type: 'rw:hello', clientId, chatId, ask, opening: true });
    return new Promise(resolve => {
      const timer = window.setTimeout(() => { status.textContent = UNABLE; }, START_LIMIT);
      const stop = client.onBackendMessage(message => {
        if (message.type !== 'rw:snapshot') return;
        if (message.ask !== ask) { question(); return; }
        done();
        status.textContent = OPENING;
        resolve();
      });
      const done = () => { clearTimeout(timer); stop(); };
      // Closed while waiting: the tab's lock is given up only once this is through.
      cleanups.push(() => { done(); resolve(); });
      question();
    });
  }

  async function addFrame(): Promise<void> {
    await startFromNow();
    if (closed) return;
    let html: string;
    try {
      const response = await fetch(ctx.assets!.url('workspace.html'), { signal: abort.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      html = await response.text();
    } catch (error) {
      if (closed) return;
      // Upstream finds the browser's error page in its frame then (index.js, windowOf).
      console.error('[Radiance Within] The workspace page did not load.', error);
      status.textContent = NOT_LOADED;
      return;
    }
    if (closed) return;
    frame = ctx.dom.createSandboxFrame({ html, autoResize: false });
    frame.onMessage(payload => fromFrame(payload as FromFrame));
    frame.element.title = 'Radiance Within workspace';
    status.textContent = TITLE;
    dialog.append(frame.element);
  }

  function fromFrame(message: FromFrame): void {
    switch (message?.type) {
      case 'ws:ready':
        if (!client.core) return;
        toFrame({ type: 'ws:init', clientId, snapshot: client.core.snapshot, page: page ?? null, chatPage: lookAtChat() });
        relaying = true;
        return;
      case 'ws:open': running = true; return;
      case 'ws:failed': status.textContent = UNABLE; return;
      case 'ws:send':
        client.send(message.message);
        if (message.message.type === 'rw:store-set' || message.message.type === 'rw:settings-patch') watchSave();
        return;
      case 'ws:call': {
        const { id, method, args } = message;
        const answer: Promise<unknown> = method === 'useRelease' ? useRelease(args[0] as UsePresetOptions | undefined)
          : method === 'continueChat' ? nextChat(args[0], Number(args[1]))
          : (client.call as (method: string, ...args: unknown[]) => Promise<unknown>)(method, ...args);
        answer.then(
          value => toFrame({ type: 'ws:reply', id, ok: true, value }),
          (error: unknown) => toFrame({ type: 'ws:reply', id, ok: false, error: error instanceof Error ? error.message : String(error) }));
        return;
      }
      case 'ws:download': saveFile(message.name, message.mime, message.bytes); return;
      case 'ws:link': openLink(message.url); return;
      case 'ws:close': leave(); return;
      case 'ws:stay':
        clearTimeout(closeTimer);
        if (unanswered) { unanswered = false; status.textContent = TITLE; }
    }
  }

  // The chat page does it (next-chat.ts). This window closes when the new chat opens.
  function nextChat(state: unknown, count: number): Promise<string> {
    return continueChat({ ctx, client, state, count, wanted: () => !closed, close: finish });
  }

  // The backend can add the preset, but only this side can select it. As upstream, 'not-selected' is the answer
  // when Lumiverse does not use it in time. Two answers are this port's own: 'superseded', when another one was
  // chosen meanwhile, which then has the last word, and 'bound', with the words for it.
  let choices = 0;
  async function useRelease(options: UsePresetOptions = {}): Promise<{ state: string; message?: string }> {
    const mine = ++choices, newest = () => mine === choices;
    const { state } = await useRadiancePreset(ctx, client, options, newest);
    if (!newest()) return { state: 'superseded' };
    if (!presetWorked(state)) return { state };
    const used = await presetInUse(client, { name: options.name, wanted: () => !closed && newest() });
    if (used || closed) return { state };
    if (!newest()) return { state: 'superseded' };
    const now = client.core?.snapshot.context;
    return now?.presetBound ? { state: 'bound', message: boundPresetGoesFirst(now.presetName, options.name) } : { state: 'not-selected' };
  }

  // Upstream knows at once whether a save worked. Here the page has shown it as saved by the time the backend
  // hears of it. A failure is told to the page (src/workspace/boot.ts); this is for when nothing comes back.
  function watchSave(): void {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => { if (client.waiting()) status.textContent = UNCONFIRMED; }, SAVE_LIMIT);
  }
  /** After the page took a backend message in: what is confirmed now, and what was refused while the window waited to close. */
  function settleSaves(message: BackendMessage): void {
    const refused = message.type === 'rw:store-conflict' ? message.entry.key : message.type === 'rw:store-failed' ? message.key : null;
    // It stays, and the page in it says why (boot.ts).
    if (closing && refused !== null && 'origin' in message && message.origin === clientId && matters(refused)) { closing = false; clearTimeout(closeTimer); wait(false); return; }
    if (client.waiting()) return;
    clearTimeout(saveTimer);
    if (status.textContent === UNCONFIRMED) status.textContent = TITLE;
    if (closing) finish();
  }

  /** The page in the frame has nothing against closing. A save that is on its way is given a moment to be refused. */
  function leave(): void {
    clearTimeout(closeTimer);
    if (unanswered) { unanswered = false; status.textContent = TITLE; }
    if (leaving || !client.waiting()) { finish(); return; }
    closing = true;
    wait(true);
    closeTimer = window.setTimeout(finish, LEAVE_LIMIT);
  }
  // While the last saves are waited for, the page takes no input: it has agreed to close, and what was typed now would
  // be gone without its question. The focus waits on Close, which still ends the wait, and goes back when the window stays.
  function wait(on: boolean): void {
    if (!frame) return;
    if (on) had = focused();
    frame.element.inert = on;
    if (!on) had?.focus();
    else if (had === frame.element) close.focus();
  }

  function dismiss(force = false): void {
    if (closed || leaving) return;
    if (closing || !running || (unanswered && !force)) { finish(); return; }
    // The page asks first when an editor holds unsaved changes or its last save failed.
    toFrame({ type: 'ws:close-request', force });
    clearTimeout(closeTimer);
    if (force) {
      leaving = true;
      closeTimer = window.setTimeout(finish, LEAVE_LIMIT);
    } else closeTimer = window.setTimeout(() => {
      unanswered = true;
      status.textContent = 'The workspace does not answer. Press Close again to close it anyway.';
    }, CLOSE_LIMIT);
  }
  function finish(): void { if (!closed) modal.dismiss(); }

  function lookAtChat(): ChatPage {
    const chatPage: ChatPage = { room: dockRoom(client), dialogue: inspectDialogue(), megumin: meguminRunning() };
    told = JSON.stringify(chatPage);
    return chatPage;
  }
  // Upstream reads these from the page around it whenever it draws. The frame is told when they change: the dock
  // is placed and dialogue is colored within a frame of what caused it.
  function tellFrame(): void {
    cancelAnimationFrame(looking);
    looking = requestAnimationFrame(() => { looking = requestAnimationFrame(() => {
      if (!relaying || closed) return;
      const before = told, chatPage = lookAtChat();
      if (told !== before) toFrame({ type: 'ws:chat-page', chatPage });
    }); });
  }

  cleanups.push(client.onBackendMessage(message => {
    // The frame first: what this settles may close the window.
    if (relaying && message.type !== 'rw:reply') toFrame({ type: 'ws:backend', message });
    settleSaves(message);
  }));
  cleanups.push(client.onChange(() => {
    if (client.core) shared = client.core.sharing();
    // Another chat or persona has a workspace of its own.
    if (scope !== undefined && scopeNow() !== scope) dismiss(true);
    else tellFrame();
  }));
  window.addEventListener('resize', tellFrame);
  cleanups.push(() => window.removeEventListener('resize', tellFrame));

  // Also when Lumiverse takes the modal away, with the extension.
  modal.onDismiss(() => {
    closed = true;
    current = null;
    abort.abort();
    clearTimeout(closeTimer);
    clearTimeout(saveTimer);
    cancelAnimationFrame(looking);
    for (const cleanup of cleanups) cleanup();
    releaseLock?.();
    if (dialog.open) dialog.close();
    frame?.destroy();
    if (returnTo?.isConnected) returnTo.focus();
  });

  // Only a page that runs can say what became of its save: not one that loads or does not answer, nor a window that
  // says in its own words why there is none.
  current = { close: () => dismiss(true), shows: key => running && !unanswered && matters(key) };
  dialog.showModal();
  open().catch((error: unknown) => {
    if (closed) return;
    console.error('[Radiance Within] The workspace did not open.', error);
    status.textContent = UNABLE;
  });
  return current;
}

/** What has the focus, also inside the shadow roots this extension draws in. */
function focused(): HTMLElement | null {
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at instanceof HTMLElement && at !== document.body ? at : null;
}

function saveFile(name: string, mime: string, bytes: ArrayBuffer): void {
  const file = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^\.+/, '').slice(0, 120) || 'radiance-within.json';
  const blob = new Blob([bytes], { type: ['application/json', 'text/plain'].includes(mime) ? mime : 'application/octet-stream' });
  // Lumiverse's Android app saves files through this; a link to a blob does nothing there.
  const native = (window as { lumiverseNativeDownloads?: { saveBlob?(blob: Blob, name: string): Promise<void> } }).lumiverseNativeDownloads;
  if (typeof native?.saveBlob === 'function') {
    native.saveBlob(blob, file).catch((error: unknown) => console.error('[Radiance Within] The file could not be saved.', error));
    return;
  }
  const url = URL.createObjectURL(blob);
  followLink(url, link => { link.download = file; });
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function openLink(address: string): void {
  let url: URL;
  try { url = new URL(address); } catch { return; }
  if (url.protocol !== 'https:') return;
  followLink(url.href, link => { link.target = '_blank'; link.rel = 'noopener noreferrer'; });
}

// In the document's body and not in the modal, where Lumiverse takes blob: addresses off links.
function followLink(href: string, prepare: (link: HTMLAnchorElement) => void): void {
  const link = document.createElement('a');
  link.href = href;
  prepare(link);
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
}
