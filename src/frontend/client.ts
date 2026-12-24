// The page's side of the protocol: says which chat is open, keeps the view of it up to date, asks the backend
// for what only it can do, and passes every message on to the workspace frame.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import type { BackendCalls, BackendMessage, FrontendMessage, RadianceClient, ViewCore } from '../shared/contract';
import { createViewCore, type ViewChange } from '../core/view-core';

const CALL_TIMEOUT = 20_000, SLOW_CALL_TIMEOUT = 60_000;
/** A hello is said again when nothing comes back: the backend may still be starting. */
const HELLO_AGAIN = [2_000, 4_000, 8_000, 15_000, 30_000];
/** Settings a snapshot depends on. Lumiverse tells extensions' backends about none of them. */
const WATCHED = ['activeChatId', 'activePersonaId', 'activeLoomPresetId'];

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
  const calls = new Map<string, { resolve(value: any): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
  let core: ViewCore | null = null, disposed = false, sent = 0;
  let soon: ReturnType<typeof setTimeout> | null = null, again: ReturnType<typeof setTimeout> | null = null, tries = 0, waiting = false;
  let toldLight: boolean | null = null;

  const each = <T>(listeners: Set<(value: T) => void>, value: T) => { for (const listener of [...listeners]) try { listener(value); } catch (error) { console.error('[Radiance Within]', error); } };
  const post = (message: FrontendMessage) => { if (!disposed) try { ctx.sendToBackend(message); } catch (error) { console.warn('[Radiance Within] Could not reach the backend.', error); } };
  const openChat = () => { try { return ctx.getActiveChat().chatId || null; } catch { return null; } };

  function hello(): void {
    if (disposed) return;
    if (soon) { clearTimeout(soon); soon = null; }
    waiting = true;
    post({ type: 'rw:hello', clientId, chatId: openChat() });
    if (again) clearTimeout(again);
    again = setTimeout(() => { again = null; tries++; hello(); }, HELLO_AGAIN[Math.min(tries, HELLO_AGAIN.length - 1)]);
  }
  /** Several reasons at once make one hello. */
  function helloSoon(delay = 40): void { if (!disposed && !soon) { waiting = true; soon = setTimeout(() => { soon = null; tries = 0; hello(); }, delay); } }

  function received(message: BackendMessage): void {
    if (message.type === 'rw:snapshot') {
      waiting = false; tries = 0;
      if (again) { clearTimeout(again); again = null; }
      if (core) core.apply(message);
      else {
        core = createViewCore(message.snapshot, { clientId, send: post });
        core.onChange(what => each(changes, what));
        each(changes, 'chat');
      }
      // The person may have moved on while this was on its way.
      if (core.snapshot.context.chatId !== openChat() && (openChat() !== null || message.snapshot.context.chatId !== null)) helloAfterMove(message.snapshot.context.chatId);
      const light = lightPage();
      if (light !== null && light !== toldLight) {
        toldLight = light;
        if ((core.snapshot.settings.lightPage === true) !== light) post({ type: 'rw:settings-patch', clientId, patch: { lightPage: light } });
      }
    } else if (message.type === 'rw:reply') {
      const call = calls.get(message.id);
      if (call) { calls.delete(message.id); clearTimeout(call.timer); if (message.ok) call.resolve(message.value); else call.reject(new Error(message.error)); }
    } else if (core && !core.apply(message) && !waiting) helloSoon();
    each(relays, message);
  }
  // Asked once per open chat: a chat the backend cannot read keeps answering "none".
  let askedFor: string | null | undefined;
  function helloAfterMove(got: string | null): void {
    const wanted = openChat();
    if (got === null && askedFor === wanted) return;
    askedFor = wanted;
    helloSoon();
  }

  cleanup.push(ctx.onBackendMessage(payload => {
    if (payload && typeof payload === 'object' && typeof (payload as any).type === 'string' && (payload as any).type.startsWith('rw:')) received(payload as BackendMessage);
  }));
  const on = (event: string, handler: (payload: any) => void) => { try { cleanup.push(ctx.events.on(event, handler)); } catch { /* This host does not have it. */ } };
  const moved = () => { askedFor = undefined; helloSoon(); };
  on('CONNECTED', moved);
  on('CHAT_SWITCHED', moved);
  // Said once the choice is saved, so the backend reads the new one.
  on('SETTINGS_UPDATED', payload => { if (WATCHED.includes(payload?.key) || Array.isArray(payload?.keys) && payload.keys.some((key: string) => WATCHED.includes(key))) moved(); });
  // The page knows of another chat before it is saved.
  try {
    const stop = ctx.state?.subscribe<{ chatId: string | null } | null>('chat.active', value => { if ((value?.chatId || null) !== (core?.snapshot.context.chatId ?? null)) moved(); });
    if (stop) cleanup.push(stop);
  } catch { /* The events above still tell. */ }

  hello();

  return {
    clientId,
    get core() { return core; },
    onChange(listener) { changes.add(listener); return () => { changes.delete(listener); }; },
    onBackendMessage(listener) { relays.add(listener); return () => { relays.delete(listener); }; },
    send: post,
    call<M extends keyof BackendCalls>(method: M, ...args: BackendCalls[M]['args']): Promise<BackendCalls[M]['result']> {
      if (disposed) return Promise.reject(new Error('Radiance Within is closed.'));
      const id = `${clientId}:${++sent}`, limit = method === 'useRelease' || method === 'readActiveLore' ? SLOW_CALL_TIMEOUT : CALL_TIMEOUT;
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
      for (const { reject, timer } of calls.values()) { clearTimeout(timer); reject(new Error('Radiance Within is closed.')); }
      calls.clear(); changes.clear(); relays.clear();
      core?.dispose();
    },
  };
}
