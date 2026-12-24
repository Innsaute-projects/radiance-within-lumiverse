// The workspace window: Lumiverse's modal around the sandboxed frame that runs upstream's page (src/workspace).
// This side passes messages between that frame and the backend, and does what the frame may not do itself:
// save files, open links and close the window.
//
// The host's modal knows no Escape key, no focus handling and no way to refuse a close. So it is opened as
// `persistent`, which leaves out its own close button, and all three are done here.
import type { SpindleFrontendContext, SpindleSandboxFrameHandle } from 'lumiverse-spindle-types';
import type { BackendMessage, RadianceClient } from '../shared/contract';
import type { FromFrame, ToFrame } from '../workspace/messages';
import { useRadiancePreset } from './inchat/use-preset';

const TITLE = 'Radiance Within';
/** How long the backend or the page may take before the window says that something is wrong. */
const START_LIMIT = 20_000;
/** How long the page may take to answer whether it can be closed. */
const CLOSE_LIMIT = 3_000;
/** How long Lumiverse may take to use a preset it was told to select, as upstream waits for SillyTavern. */
const PRESET_LIMIT = 4_000;
/** How long a save may go unconfirmed before the window says so. */
const SAVE_LIMIT = 10_000;

export interface WorkspaceWindow { close(): void }

/** Only one window at a time. */
let current: (WorkspaceWindow & { focus(): void }) | null = null;
let windows = 0;

/** Opens the workspace on `page` (a page id of upstream's, such as "bonds"), or on the page last used. */
export function openWorkspace(ctx: SpindleFrontendContext, client: RadianceClient, page?: string): WorkspaceWindow {
  if (current) { current.focus(); return current; }

  const returnTo = document.activeElement;
  const clientId = `${client.clientId}:workspace-${++windows}`;
  const modal = ctx.ui.showModal({ title: TITLE, width: 1580, maxHeight: 1200, persistent: true });
  const root = modal.root;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', TITLE);
  root.style.cssText = 'display:flex;flex-direction:column;overflow:hidden;background:#101e30';

  const status = element('span', 'font-size:13px;color:var(--lumiverse-text-dim)');
  status.setAttribute('role', 'status');
  const closeButton = element('button', 'padding:6px 14px;font:inherit;font-size:14px;cursor:pointer;color:var(--lumiverse-text);'
    + 'background:var(--lumiverse-fill-subtle);border:1px solid var(--lumiverse-border);border-radius:7px');
  closeButton.type = 'button';
  closeButton.textContent = 'Close';
  const controls = element('div', 'display:flex;align-items:center;gap:12px;margin-left:auto');
  controls.append(status, closeButton);
  // Beside the title when the modal is built as it is today, else in a row of their own.
  const header = root.parentElement?.previousElementSibling;
  if (header?.textContent === TITLE) header.append(controls);
  else {
    controls.style.padding = '8px 12px';
    root.append(controls);
  }

  const stage = element('div', 'position:relative;flex:1;min-height:0');
  const notice = element('div', 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;'
    + 'gap:14px;padding:24px;text-align:center;color:#f2e8ce;background:#101e30');
  notice.setAttribute('role', 'status');
  // Tab from the last control comes here, and goes on to the first one instead of to the page behind.
  const fence = element('span', 'position:absolute;width:0;height:0');
  fence.tabIndex = 0;
  fence.addEventListener('focus', () => closeButton.focus());
  stage.append(notice);
  root.append(stage, fence);

  let frame: SpindleSandboxFrameHandle | null = null;
  /** The key of the workspace on screen. Null while it is still opening. */
  let scope: string | null = null;
  /** The page's script has its snapshot, so what comes from the backend goes to it as well. */
  let relaying = false;
  /** The page is drawn and can be asked whether it may close. */
  let running = false;
  let leaving = false;
  let closed = false;
  let unanswered = false;
  let startTimer = 0, closeTimer = 0, saveTimer = 0;
  const abort = new AbortController();
  const unsaved = new Set<string>();
  const cleanups: (() => void)[] = [];

  const toFrame = (message: ToFrame) => frame?.postMessage(message);

  function say(text: string, retry = false): void {
    notice.replaceChildren(element('p', 'margin:0;max-width:34em;line-height:1.6', text));
    if (retry) {
      const again = element('button', closeButton.style.cssText, 'Try again');
      again.type = 'button';
      again.style.color = 'inherit';
      again.addEventListener('click', start);
      notice.append(again);
    }
    notice.hidden = false;
    notice.style.display = 'flex';
  }

  function fail(text: string): void {
    clearTimeout(startTimer);
    frame?.destroy();
    frame = null;
    relaying = running = false;
    say(text, true);
  }

  function start(): void {
    clearTimeout(startTimer);
    say('Opening workspace…');
    startTimer = window.setTimeout(() => fail(client.core
      ? 'The workspace did not start.'
      : 'Radiance Within’s backend does not answer. Check in the Extensions panel that it is running.'), START_LIMIT);
    void begin();
  }

  async function begin(): Promise<void> {
    if (frame || leaving) return;
    const core = client.core;
    // Called again once the first snapshot is here.
    if (!core) return;
    scope = core.workspaceScope();
    if (!scope) { clearTimeout(startTimer); say('Open a chat with an active persona to use this workspace.'); return; }
    if (!ctx.assets) { clearTimeout(startTimer); say('This version of Lumiverse cannot show the workspace. Update Lumiverse, then open it again.'); return; }
    let html: string;
    try {
      const response = await fetch(ctx.assets.url('workspace.html'), { signal: abort.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      html = await response.text();
      if (!html.includes('<div id="app">')) throw new Error('not the workspace page');
    } catch (error) {
      if (!closed) { console.error('[Radiance Within] The workspace page did not load.', error); fail('The workspace page could not be loaded. Check the connection to Lumiverse.'); }
      return;
    }
    if (closed || frame) return;
    frame = ctx.dom.createSandboxFrame({ html, autoResize: false, minHeight: 200, initialHeight: Math.max(200, stage.clientHeight) });
    frame.onMessage(payload => fromFrame(payload as FromFrame));
    frame.element.title = 'Radiance Within workspace';
    frame.element.style.height = '100%';
    frame.element.style.background = '#0b1b2d';
    stage.prepend(frame.element);
  }

  function fromFrame(message: FromFrame): void {
    switch (message?.type) {
      case 'ws:ready':
        if (!client.core) return;
        toFrame({ type: 'ws:init', clientId, snapshot: client.core.snapshot, page: page ?? null });
        relaying = true;
        return;
      case 'ws:open':
        clearTimeout(startTimer);
        running = true;
        notice.style.display = 'none';
        if (document.activeElement === closeButton || document.activeElement === document.body) frame?.element.focus();
        return;
      case 'ws:failed':
        fail(`The workspace could not open. ${message.error}`);
        return;
      case 'ws:send':
        if (message.message.type === 'rw:store-set') watchSave(message.message.key);
        client.send(message.message);
        return;
      case 'ws:call': {
        const { id, method, args } = message;
        const answer: Promise<unknown> = method === 'useRelease'
          ? useRelease(args[0] as { restore?: boolean } | undefined)
          : (client.call as (method: string, ...args: unknown[]) => Promise<unknown>)(method, ...args);
        answer.then(
          value => toFrame({ type: 'ws:reply', id, ok: true, value }),
          (error: unknown) => toFrame({ type: 'ws:reply', id, ok: false, error: error instanceof Error ? error.message : String(error) }));
        return;
      }
      case 'ws:download': saveFile(message.name, message.mime, message.bytes); return;
      case 'ws:link': openLink(message.url); return;
      case 'ws:close': finish(); return;
      case 'ws:stay':
        clearTimeout(closeTimer);
        frame?.element.focus();
    }
  }

  // The backend can add the preset, but only this side can select it.
  async function useRelease(options: { restore?: boolean } = {}): Promise<{ state: string }> {
    const result = await useRadiancePreset(ctx, client, options);
    if (!['added', 'selected', 'changed'].includes(result.state) || !client.core?.snapshot.context.chatId) return result;
    // A preset bound to the chat, the character or the persona goes before the selected one.
    const until = Date.now() + PRESET_LIMIT;
    while (!closed && !client.core.snapshot.context.presetActive) {
      if (Date.now() > until) return { state: 'not-selected' };
      await new Promise(done => setTimeout(done, 100));
    }
    return result;
  }

  // The page says "Saved" as soon as it has handed a save over. When the backend does not confirm it, this does.
  function watchSave(key: string): void {
    unsaved.add(key);
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => { if (unsaved.size) status.textContent = 'Lumiverse has not confirmed your latest changes yet'; }, SAVE_LIMIT);
  }
  function confirmSaves(message: BackendMessage): void {
    if ((message.type !== 'rw:store' && message.type !== 'rw:store-conflict') || message.origin !== clientId) return;
    for (const { key } of message.type === 'rw:store' ? message.entries : [message.entry]) unsaved.delete(key);
    if (unsaved.size) return;
    clearTimeout(saveTimer);
    status.textContent = '';
  }

  /** The person's own close: the page asks first when an editor holds unsaved changes. */
  function requestClose(): void {
    if (!running || unanswered) { finish(); return; }
    toFrame({ type: 'ws:close-request', force: false });
    clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      unanswered = true;
      status.textContent = 'The workspace does not answer. Press Close again to close it anyway';
    }, CLOSE_LIMIT);
  }

  /** Without asking, as upstream when the chat changes. Saves the page has just made still get through. */
  function forceClose(): void {
    if (leaving) return;
    leaving = true;
    if (!running) { finish(); return; }
    toFrame({ type: 'ws:close-request', force: true });
    clearTimeout(closeTimer);
    closeTimer = window.setTimeout(finish, 1_000);
  }

  function finish(): void { if (!closed) modal.dismiss(); }

  // The frame fills the modal, whose body has a padding and as much height as its content asks for.
  function fit(): void {
    const body = root.parentElement;
    if (!body) return;
    const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(body);
    root.style.margin = [paddingTop, paddingRight, paddingBottom, paddingLeft].map(value => `-${value}`).join(' ');
    root.style.height = '9999px';
    // Should the modal ever stop limiting its height, the frame still ends inside the screen.
    root.style.height = `${body.clientHeight < 9999 ? body.clientHeight : window.innerHeight - 100}px`;
  }

  function onKey(event: KeyboardEvent): void {
    const at = document.activeElement;
    // Something else may lie over this window, such as a question of Lumiverse's.
    if (at && at !== document.body && at !== closeButton && !root.contains(at)) return;
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) requestClose();
    } else if (event.key === 'Tab' && event.shiftKey && at === closeButton && frame) {
      event.preventDefault();
      frame.element.focus();
    }
  }

  function listen(target: EventTarget | null, type: string, handler: any, capture = false): void {
    target?.addEventListener(type, handler, capture);
    cleanups.push(() => target?.removeEventListener(type, handler, capture));
  }

  closeButton.addEventListener('click', requestClose);
  listen(document, 'keydown', onKey, true);
  // After the modal's own listeners for the same things, so it has its new size by then.
  listen(window, 'resize', fit);
  listen(window.visualViewport, 'resize', fit);
  const scale = new MutationObserver(fit);
  scale.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  cleanups.push(() => scale.disconnect());

  cleanups.push(client.onBackendMessage(message => {
    confirmSaves(message);
    if (relaying && message.type !== 'rw:reply') toFrame({ type: 'ws:backend', message });
    // The client takes the first snapshot in at the same moment, before or after this.
    if (!scope && !leaving) queueMicrotask(() => { void begin(); });
  }));
  cleanups.push(client.onChange(() => {
    if (scope && client.core?.workspaceScope() !== scope) forceClose();
  }));

  modal.onDismiss(() => {
    closed = leaving = true;
    current = null;
    abort.abort();
    for (const timer of [startTimer, closeTimer, saveTimer]) clearTimeout(timer);
    for (const cleanup of cleanups) cleanup();
    frame?.destroy();
    if (returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus({ preventScroll: true });
  });

  current = { close: forceClose, focus: () => (running && frame ? frame.element : closeButton).focus() };
  fit();
  closeButton.focus();
  start();
  return current;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = css;
  if (text) node.textContent = text;
  return node;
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
