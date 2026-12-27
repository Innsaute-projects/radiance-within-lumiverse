// A client over a make-believe backend. The test plays the backend through `lab`.
import { createViewCore } from '../../src/core/view-core.ts';
import type { BackendMessage, ChatContext, FrontendMessage, RadianceClient, Snapshot, StMessage, StoreEntry, ViewCore } from '../../src/shared/contract.ts';
import { chat, saved, story } from './story.ts';

export function backend(change: Partial<Snapshot> = {}) {
  const byHand: string[] = [], sent: FrontendMessage[] = [], calls: { method: string; args: unknown[] }[] = [];
  const listeners = new Set<(what: any) => void>(), relays = new Set<(message: BackendMessage) => void>(), refusals = new Set<(key: string) => void>();
  const snapshot: Snapshot = { seq: 1, context: { ...chat }, messages: story(), store: saved(), settings: {}, generating: false, ...change };
  const answers: Record<string, unknown> = { useRelease: { state: 'selected', presetId: 'preset-rw' }, missingPermissions: [], toast: true };
  // away: another chat is open and its snapshot is not in (client.ts).
  let core: ViewCore | null = null, seq = 1, away = false;
  const all = (what: any) => { for (const listener of listeners) listener(what); };
  const send = (message: FrontendMessage) => {
    sent.push(message);
    // The backend confirms settings; the store is not written here.
    if (message.type === 'rw:settings-patch') setTimeout(() => tell({ type: 'rw:settings', seq: ++seq, settings: { ...core!.snapshot.settings, ...message.patch }, answers: message.id }), 5);
  };
  function connect() {
    core = createViewCore(snapshot, { clientId: 'page', send });
    core.onChange(what => { if (!away) all(what); });
    all('chat');
  }
  // In the order of client.ts: the core knows it first.
  function tell(message: BackendMessage) { core!.apply(message); for (const relay of relays) relay(message); }
  const client: RadianceClient = {
    clientId: 'page', get core() { return away ? null : core; }, send, dispose() {}, waiting: () => false,
    byHand(key) { byHand.push(key); },
    onRefused(listener) { refusals.add(listener); return () => { refusals.delete(listener); }; },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    onBackendMessage(listener) { relays.add(listener); return () => { relays.delete(listener); }; },
    call: async (method: string, ...args: unknown[]) => { calls.push({ method, args }); if (!(method in answers)) throw new Error(`No answer for ${method}`); return structuredClone(answers[method]) as any; },
  };
  return {
    client, connect, tell, sent, byHand, calls, answers,
    /** The backend refused a save made in the workspace. */
    refuse(key: string) { for (const listener of refusals) listener(key); },
    get core() { return core!; },
    chat: (): StMessage[] => core!.snapshot.messages,
    messages(from: number, messages: StMessage[]) { tell({ type: 'rw:messages', chatId: core!.snapshot.context.chatId!, seq: ++seq, from, messages }); },
    /** writing: a new reply's message, which the backend leaves out of the chat until it has text. Any other kind is written into the last one. */
    generating(generating: boolean, generationType = 'normal', writing: string | null = ['swipe', 'regenerate', 'continue'].includes(generationType) ? core!.snapshot.messages.at(-1)?.lumiId ?? null : null) {
      tell({ type: 'rw:generating', chatId: core!.snapshot.context.chatId!, generating, generationType, ...(generating ? { writing } : {}) });
    },
    context(patch: Partial<ChatContext>) { const context = { ...core!.snapshot.context, ...patch }; tell({ type: 'rw:context', chatId: context.chatId, seq: ++seq, context }); },
    /** Another chat is opened: until open() brings its snapshot there is no core. */
    leave() { away = true; all('chat'); },
    open(patch: Partial<ChatContext>, messages: StMessage[]) {
      tell({ type: 'rw:snapshot', snapshot: { ...core!.snapshot, seq: ++seq, context: { ...core!.snapshot.context, ...patch }, messages } });
      if (away) { away = false; all('chat'); }
    },
    store(entries: StoreEntry[]) { tell({ type: 'rw:store', seq: ++seq, entries }); },
    settings(settings: Record<string, unknown>) { tell({ type: 'rw:settings', seq: ++seq, settings }); },
  };
}
export type TestBackend = ReturnType<typeof backend>;

/** What src/frontend/index.ts gets for its client.ts in the test page. */
export let current: TestBackend;
export const prepare = (change?: Partial<Snapshot>) => current = backend(change);
export const createClient = (): RadianceClient => current.client;
