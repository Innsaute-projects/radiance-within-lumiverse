// The page's side of the protocol: says which chat is open, keeps the view of it up to date, asks the backend
// for what only it can do, and passes every message on to the workspace frame.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import type { BackendCalls, BackendMessage, FrontendMessage, RadianceClient, Snapshot, ViewCore } from '../shared/contract';
import { PartReceiver, PartSender } from '../shared/parts';
import { createViewCore, type ViewChange } from '../core/view-core';

const CALL_TIMEOUT = 20_000, SLOW_CALL_TIMEOUT = 60_000;
/** A hello is said again when nothing comes back: the backend may still be starting. */
const HELLO_AGAIN = [2_000, 4_000, 8_000, 15_000, 30_000];
/** Once the backend has heard it, a long chat may take its time on a slow line. Every part that comes starts this anew. */
const SNAPSHOT_PATIENCE = 60_000;
/** A save the backend has not confirmed by then counts as failed until it does. */
const SAVE_PATIENCE = 30_000;
/** A long message begins again when not one of its parts is answered for this long: the backend was restarted. */
const PART_PATIENCE = 120_000;
type Save = Extract<FrontendMessage, { type: 'rw:store-set' }>;
/** What a chat runs with. Lumiverse tells extensions' backends about none of these choices. */
const CHOICES = ['activePersonaId', 'activeLoomPresetId', 'activeProfileId'];
/** Lumiverse fades a changed theme's colors in over 280 ms. */
const THEME_SETTLED = 350;

/** Whether the page behind the story is a light one; dialogue colors have to be readable on it. */
function lightPage(): boolean | null {
  try {
    for (let node: Element | null = document.querySelector('[data-message-id]') ?? document.body; node; node = node.parentElement) {
      const [red, green, blue, solid = 1] = (/^rgba?\(([^)]*)\)/.exec(getComputedStyle(node).backgroundColor)?.[1]?.match(/[\d.]+/g) ?? []).map(Number);
      if (blue !== undefined && solid > 0.5) return red! * 0.299 + green! * 0.587 + blue * 0.114 > 140;
    }
  } catch { /* No page to look at. */ }
  return null;
}

export function createClient(ctx: SpindleFrontendContext): RadianceClient {
  // Only to tell this page's writes from another's.
  const clientId = `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const changes = new Set<(what: ViewChange) => void>(), relays = new Set<(message: BackendMessage) => void>(), cleanup: (() => void)[] = [];
  const refusals = new Set<(key: string) => void>();
  /** Keys saved in the workspace, or by hand on the page, until they are confirmed or refused. */
  const byHand = new Set<string>();
  const calls = new Map<string, { resolve(value: any): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
  let core: ViewCore | null = null, disposed = false, sent = 0;
  // Another chat is open than the one the core holds: until its snapshot is in there is no core for anyone else, so
  // that nothing is read from, or written into, the old story.
  let away = true;
  let soon: ReturnType<typeof setTimeout> | null = null, again: ReturnType<typeof setTimeout> | null = null, tries = 0, waiting = false;
  /** The question that is open, and the chat it is about. */
  let ask = { id: '', chatId: null as string | null }, asks = 0;
  let toldLight: boolean | null = null, themed: ReturnType<typeof setTimeout> | null = null;

  const each = <T>(listeners: Set<(value: T) => void>, value: T) => { for (const listener of [...listeners]) try { listener(value); } catch (error) { console.error('[Radiance Within]', error); } };
  /** When a settings patch was handed to the sender, where it may wait behind a long save. */
  const queued = new WeakMap<FrontendMessage, number>();
  const put = (message: FrontendMessage) => {
    if (disposed) return;
    // Its ages are those of the moment it leaves.
    const since = queued.get(message), waited = since === undefined ? 0 : Date.now() - since;
    let leaving = message;
    if (waited && message.type === 'rw:settings-patch') { const { patch, ages } = message; leaving = { ...message, ages: Object.fromEntries(Object.keys(patch).map(key => [key, (ages?.[key] ?? 0) + waited])) }; }
    try { ctx.sendToBackend(leaving); } catch (error) { console.warn('[Radiance Within] Could not reach the backend.', error); }
  };
  const sender = new PartSender<FrontendMessage>(put, clientId, PART_PATIENCE), receiver = new PartReceiver<BackendMessage>(put);
  /** Everything to the backend goes through here. */
  function post(message: FrontendMessage): void {
    if (disposed) return;
    if (message.type === 'rw:settings-patch') queued.set(message, Date.now());
    if (message.type === 'rw:store-set') {
      expect(message);
      // Of several saves that wait for a slow line only the last one counts.
      sender.send(message, { replaces: older => older.type === 'rw:store-set' && older.key === message.key && older.clientId === message.clientId });
    } else if (message.type === 'rw:hello') sender.send(message, { replaces: older => older.type === 'rw:hello' && older.clientId === message.clientId && older.opening === message.opening });
    else sender.send(message);
  }
  /**
   * What the workspace frame says. Its writes count in this page's copy at once, which holds them until the backend
   * shows them: the frame dies with its window. Under this page's id, a window opened again may write on top of them.
   */
  function fromWindow(message: FrontendMessage): void {
    if (disposed) return;
    // Its question after a gap in its numbering: the page asks, and passes the answer on. The one of the workspace
    // opening is a question of its own.
    if (message.type === 'rw:hello' && !message.opening) { if (!waiting) helloSoon(); return; }
    if (message.type !== 'rw:store-set' && message.type !== 'rw:settings-patch') { post(message); return; }
    const own = { ...message, clientId };
    core?.take(own);
    if (own.type === 'rw:store-set') byHand.add(own.key);
    post(own);
  }

  // Saves the backend has not answered yet, by key. A page that shows "saved" while nothing answers would lose the edit.
  const saves = new Map<string, { message: Save; timer: ReturnType<typeof setTimeout> | null; failed: boolean }>();
  function expect(message: Save): void {
    const { key } = message, save = saves.get(key) ?? { message, timer: null, failed: false };
    save.message = message;
    saves.set(key, save);
    if (save.timer) clearTimeout(save.timer);
    save.timer = setTimeout(() => {
      save.timer = null; save.failed = true;
      deliver({ type: 'rw:store-failed', origin: clientId, key, error: 'Lumiverse does not answer.' });
    }, SAVE_PATIENCE);
  }
  /** The newest save of this key is answered; true when it had been called failed before. */
  function answered(key: string): boolean {
    const save = saves.get(key);
    if (save?.timer) clearTimeout(save.timer);
    saves.delete(key); byHand.delete(key);
    return save?.failed === true;
  }
  /** Whether the backend shows the value that was saved last, and not one that a newer save has replaced. */
  const shows = (key: string, value: string | null) => { const save = saves.get(key); return !!save && save.message.value === value; };
  /** A snapshot shows which saves arrived. One that got lost is sent again by the core. */
  function settleSaves({ store, seq }: Snapshot): void {
    for (const key of [...saves.keys()]) {
      const entry = store.find(item => item.key === key);
      if (shows(key, entry?.value ?? null) && answered(key) && entry) deliver({ type: 'rw:store', seq, entries: [entry], origin: clientId, saved: true });
    }
  }
  const openChat = () => { try { return ctx.getActiveChat().chatId || null; } catch { return null; } };
  /** The chat last heard of here, which is not the core's while its snapshot is on the way. */
  let here = openChat();

  /** repeat: the same question once more, for a backend that may not have heard it. */
  function hello(repeat = false): void {
    if (disposed) return;
    if (soon) { clearTimeout(soon); soon = null; }
    waiting = true;
    const chatId = openChat();
    if (!repeat || !ask.id || ask.chatId !== chatId) ask = { id: `${clientId}:${++asks}`, chatId };
    post({ type: 'rw:hello', clientId, chatId, ask: ask.id });
    wait(HELLO_AGAIN[Math.min(tries, HELLO_AGAIN.length - 1)]!, () => { tries++; hello(true); });
  }
  function wait(delay: number, then: () => void): void {
    if (again) clearTimeout(again);
    again = setTimeout(() => { again = null; then(); }, delay);
  }
  /** The answer is on its way: asking again would only put a second copy behind the first. */
  const patient = () => { if (waiting && !soon) wait(SNAPSHOT_PATIENCE, () => { tries = 0; hello(); }); };
  /** Several reasons at once make one hello. */
  function helloSoon(): void { if (!disposed && !soon) { waiting = true; soon = setTimeout(() => { soon = null; tries = 0; hello(); }, 40); } }

  function received(message: BackendMessage): void {
    if (message.type === 'rw:hello-ok') { if (message.ask === ask.id) patient(); return; }
    if (message.type === 'rw:part-ok') {
      sender.answer(message);
      // The line is slow, not dead.
      for (const { message: save, timer } of saves.values()) if (timer) expect(save);
      return;
    }
    if (message.type === 'rw:part') { patient(); const whole = receiver.take(message); if (whole) received(whole); return; }
    let refused: string | null = null;
    if (message.type === 'rw:store' && message.origin === clientId) {
      const late = message.entries.filter(({ key, value }) => shows(key, value) && answered(key));
      if (late.length) { deliver({ ...message, saved: true }); return; }
    } else if (message.type === 'rw:store-conflict' && message.origin === clientId) {
      if (byHand.has(message.entry.key)) refused = message.entry.key;
      answered(message.entry.key);
    } else if (message.type === 'rw:store-failed' && message.origin === clientId) answered(message.key);
    deliver(message);
    // After the workspace heard of it, which says it itself while it is open.
    if (refused !== null) each(refusals, refused);
    if (message.type === 'rw:snapshot') settleSaves(message.snapshot);
  }
  function deliver(message: BackendMessage): void {
    if (message.type === 'rw:snapshot') takeSnapshot(message);
    else if (message.type === 'rw:reply') {
      const call = calls.get(message.id);
      if (call) { calls.delete(message.id); clearTimeout(call.timer); if (message.ok) call.resolve(message.value); else call.reject(new Error(message.error)); }
    } else if (core) {
      const shared = core.sharing(), took = core.apply(message);
      // A switch of "one set of settings" that came too late is taken back. What an unsaved chat then runs on is the
      // backend's to say.
      const back = message.type === 'rw:settings' && message.answers !== undefined && shared !== core.sharing();
      if ((!took || back) && !waiting) helloSoon();
    }
    // The frame's copy is a copy of the page's, with what the backend does not show yet.
    each(relays, core && message.type === 'rw:snapshot' ? { ...message, snapshot: core.snapshot } : core && message.type === 'rw:settings' ? { ...message, settings: core.snapshot.settings } : message);
  }
  function takeSnapshot(message: Extract<BackendMessage, { type: 'rw:snapshot' }>): void {
    // A chat the backend cannot read is answered with "no chat", which is told from another one's by the question.
    const mine = message.snapshot.context.chatId === here || (message.ask !== undefined && message.ask === ask.id && ask.chatId === here);
    // For a chat that was left while this was on its way: it carries the numbering and is taken in, and nobody is
    // told. The question for the chat that is open is out already.
    if (mine) {
      waiting = false; tries = 0;
      if (again) { clearTimeout(again); again = null; }
    }
    if (core) core.apply(message);
    else {
      core = createViewCore(message.snapshot, { clientId, send: post });
      core.onChange(what => { if (!away) each(changes, what); });
    }
    if (!mine) return;
    if (away) { away = false; each(changes, 'chat'); }
    tellLight();
  }
  /** Dialogue colors are worked out in the backend, which cannot see the page. */
  function tellLight(): void {
    if (!core || away) return;
    const light = lightPage();
    if (light === null || light === toldLight) return;
    toldLight = light;
    // Kept like any other setting, so that it is sent again when it gets lost.
    if ((core.snapshot.settings.lightPage === true) !== light) fromWindow({ type: 'rw:settings-patch', clientId, id: `${clientId}:light:${++sent}`, patch: { lightPage: light } });
  }

  cleanup.push(ctx.onBackendMessage(payload => {
    if (payload && typeof payload === 'object' && typeof (payload as any).type === 'string' && (payload as any).type.startsWith('rw:')) received(payload as BackendMessage);
  }));
  const on = (event: string, handler: (payload: any) => void) => { try { cleanup.push(ctx.events.on(event, handler)); } catch { /* This host does not have it. */ } };
  // The backend may know nothing of this page any more, under a new name of its questions: the same one would not be
  // answered twice. What was on its way is lost with a broken connection.
  const lost = () => { sender.restart(); helloSoon(); };
  // The socket says it once when it opens, and again when the server has signed it in.
  on('CONNECTED', payload => { if (payload?.userId) lost(); });
  on('SPINDLE_EXTENSION_LOADED', payload => { if (payload?.extensionId === ctx.host.extensionInstallationId) lost(); });
  // The chat is the same, but who or what it runs with may be another one. The backend answers by what differs.
  const chosen = () => post({ type: 'rw:context-changed', clientId });
  on('SETTINGS_UPDATED', payload => { if (CHOICES.includes(payload?.key) || Array.isArray(payload?.keys) && payload.keys.some((key: string) => CHOICES.includes(key))) chosen(); });
  // A binding of a preset to a chat, a character, a persona or a connection; the other keys never change which one is used.
  on('PRESET_PROFILE_CHANGED', payload => { if (String(payload?.key).startsWith('presetProfile:')) chosen(); });
  // The page knows of another chat before it is saved, and tells it again once its character is known. The settings
  // and the event that follow the save go to every device of the account, and say nothing this did not.
  try {
    const stop = ctx.state?.subscribe<{ chatId: string | null } | null>('chat.active', () => {
      const now = openChat();
      if (now === here) return;
      here = now; away = true;
      each(changes, 'chat');
      helloSoon();
    });
    if (stop) cleanup.push(stop);
  } catch { /* Without it a move goes unnoticed; the oldest Lumiverse this needs has it. */ }
  // A theme's colors are written on the root element, which a character's or an extension's theme can change too.
  if (typeof MutationObserver === 'function' && typeof document === 'object') {
    const watcher = new MutationObserver(() => { themed ??= setTimeout(() => { themed = null; tellLight(); }, THEME_SETTLED); });
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme-mode', 'style'] });
    cleanup.push(() => watcher.disconnect());
  }

  hello();

  return {
    clientId,
    get core() { return away ? null : core; },
    onChange(listener) { changes.add(listener); return () => { changes.delete(listener); }; },
    onBackendMessage(listener) { relays.add(listener); return () => { relays.delete(listener); }; },
    send: fromWindow,
    waiting: () => core?.waiting() ?? false,
    byHand(key) { byHand.add(key); },
    onRefused(listener) { refusals.add(listener); return () => { refusals.delete(listener); }; },
    call<M extends keyof BackendCalls>(method: M, ...args: BackendCalls[M]['args']): Promise<BackendCalls[M]['result']> {
      if (disposed) return Promise.reject(new Error('Radiance Within is closed.'));
      const id = `${clientId}:${++sent}`, limit = method === 'useRelease' || method === 'readActiveLore' || method === 'saveRecords' ? SLOW_CALL_TIMEOUT : CALL_TIMEOUT;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { calls.delete(id); reject(new Error('Radiance Within did not answer in time.')); }, limit);
        calls.set(id, { resolve, reject, timer });
        post({ type: 'rw:call', clientId, id, method, args });
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const stop of cleanup.splice(0)) try { stop(); } catch { /* The page is going away. */ }
      if (soon) clearTimeout(soon);
      if (again) clearTimeout(again);
      if (themed) clearTimeout(themed);
      sender.clear();
      for (const { timer } of saves.values()) if (timer) clearTimeout(timer);
      saves.clear(); byHand.clear(); refusals.clear();
      for (const { reject, timer } of calls.values()) { clearTimeout(timer); reject(new Error('Radiance Within is closed.')); }
      calls.clear(); changes.clear(); relays.clear();
      core?.dispose();
    },
  };
}
