// The page around the workspace in the browser test: a make-believe Lumiverse with a backend that keeps the
// store and its revisions. The test drives it through window.lab.
import { createViewCore } from '../../src/core/view-core';
// As a whole: scripts/check-scope.sh builds this page over the baseline too, which has not all of these names.
import * as frameWindow from '../../src/frontend/workspace-window';
import type { BackendMessage, FrontendMessage, RadianceClient, Snapshot, ViewCore } from '../../src/shared/contract';
import { createSandboxFrame, showModal } from './lumiverse';
import { chat, messages, noChat, scope, snapshot } from './story';

const clientId = 'page';
const sent: FrontendMessage[] = [];
const calls: { method: string; args: unknown[] }[] = [];
const store = new Map<string, { value: string | null; rev: number; by?: string }>();
const relays = new Set<(message: BackendMessage) => void>();
let seq = 1, core: ViewCore, mute = false;
/** A line that is slower than any test: the backend's answers wait here until they are let go. */
let held: (() => void)[] | null = null;
// away: another chat is open and its snapshot is not in (client.ts).
let away = false;
const viewers = new Set<Parameters<ViewCore['onChange']>[0]>();

function tell(message: BackendMessage): void {
  core.apply(message);
  for (const relay of relays) relay(message);
}
function send(message: FrontendMessage): void {
  // As client.ts takes the frame's writes: into the page's copy, under the page's id.
  if (message.type === 'rw:store-set' || message.type === 'rw:settings-patch') { message = { ...message, clientId }; core.take?.(message); }
  sent.push(message);
  if (mute) return;
  const answer = () => {
    // Asked as the workspace of an unsaved chat opens: what stands here, once more.
    if (message.type === 'rw:hello') tell({ type: 'rw:snapshot', snapshot: { ...structuredClone(core.snapshot), seq }, ask: message.ask });
    else if (message.type === 'rw:store-set') {
      const now = store.get(message.key) ?? { value: null, rev: 0 };
      // A window that saves twice before the first save is confirmed has overtaken nobody but itself.
      if (message.baseRev !== now.rev && now.by !== message.clientId) {
        tell({ type: 'rw:store-conflict', id: message.id, origin: message.clientId, entry: { key: message.key, value: now.value, rev: now.rev } });
        return;
      }
      write(message.key, message.value, message.clientId);
    } else if (message.type === 'rw:settings-patch') {
      Object.assign(settings, message.patch);
      tell({ type: 'rw:settings', seq: ++seq, settings: { ...settings }, answers: message.id });
    }
  };
  if (held) held.push(answer); else setTimeout(answer, 5);
}
function write(key: string, value: string | null, origin?: string): void {
  const rev = (store.get(key)?.rev ?? 0) + 1;
  store.set(key, { value, rev, by: origin });
  tell({ type: 'rw:store', seq: ++seq, entries: [{ key, value, rev }], ...(origin ? { origin } : {}) });
}
const settings: Record<string, unknown> = {};
const answers: Record<string, unknown> = {
  releaseStatus: { state: 'complete', ok: true, fieldsChecked: 9, failed: [], mode: 'release' }, presetEdited: false, publicContextStatus: null, groupLore: {},
  saveRecords: true, toast: true, readActiveLore: { books: [] }, cards: [{ id: 'char-mira', name: 'Mira' }, { id: 'char-bram', name: 'Bram' }], useRelease: { state: 'selected' }, requestStoryUpdate: true, queuePublicContext: true,
};
const client: RadianceClient = {
  clientId, byHand() {},
  get core() { return away ? null : core; },
  onChange(listener) {
    viewers.add(listener);
    const stop = core.onChange(what => { if (!away) listener(what); });
    return () => { viewers.delete(listener); stop(); };
  },
  call: async (method: string, ...args: unknown[]) => {
    calls.push({ method, args });
    if (method === 'saveRecords' && records.hold) await new Promise<void>(done => { records.held.push(done); });
    if (method !== 'useRelease') return structuredClone(answers[method]) as any;
    // In this Lumiverse a preset's id is its name.
    const presetId = (args[0] as { name?: string }).name ?? chat.presetName!;
    if (presets.hold.includes(presetId)) await new Promise<void>(done => { presets.held.push(done); });
    return { ...answers.useRelease as object, presetId };
  },
  onBackendMessage(listener) { relays.add(listener); return () => { relays.delete(listener); }; },
  send,
  waiting: () => core.waiting(),
  onRefused: () => () => {},
  dispose() {},
};
/** `hold`: saveRecords waits in `held` until it is let go. */
const records = { hold: false, held: [] as (() => void)[] };
/** The chats opened by their route. */
const opened: string[] = [];
/** Lumiverse's part in choosing a preset. `bound`: the chat has one of its own. `hold`: the ones the backend is still adding until `held` lets them go. */
const presets = { selected: [] as string[], bound: false, refuses: false, unheard: false, hold: [] as string[], held: [] as (() => void)[], timer: 0 };
function usePreset(presetName: string): void {
  tell({ type: 'rw:context', chatId: core.snapshot.context.chatId, seq: ++seq, context: { ...core.snapshot.context, presetName, presetActive: presetName !== 'Default', presetBound: presets.bound } });
}
const ctx: any = {
  ui: { showModal }, dom: { createSandboxFrame }, assets: { url: (path: string) => `/${path}` },
  host: { surfaces: {
    list: () => [{ kind: 'entity_action', id: 'switch_preset' }],
    async invoke(ref: { kind: string }, { presetId, chatId }: { presetId: string; chatId?: string }) {
      // A route of Lumiverse's own: the other chat is open at once, its snapshot not yet.
      if (ref.kind === 'route') { opened.push(chatId!); move(true); return; }
      if (presets.refuses) throw new Error('HOST_ACTION_UNAVAILABLE:entity_action:switch_preset');
      presets.selected.push(presetId);
      clearTimeout(presets.timer); // only the last choice is saved
      if (!presets.unheard) presets.timer = window.setTimeout(() => usePreset(presets.bound ? core.snapshot.context.presetName! : presetId), 150);
    },
  } },
};

function start(first: Snapshot): void {
  store.clear();
  for (const { key, value, rev } of first.store) store.set(key, { value, rev });
  core = createViewCore(first, { clientId, send });
}
start(snapshot());

/** Another chat is opened, and later its snapshot is in. */
function move(on: boolean): void {
  away = on;
  for (const listener of [...viewers]) listener('chat');
}

const lab = {
  move, opened, records, sent, calls, store, scope, answers, presets, usePreset, tell, write, start, snapshot, chat, noChat, messages, core: () => core,
  mute: (on: boolean) => { mute = on; },
  hold: () => { held = []; },
  release: () => { const waiting = held ?? []; held = null; for (const answer of waiting) answer(); },
  open: (page?: string) => frameWindow.openWorkspace(ctx, client, page),
  /** What index.ts asks before it says by toast what became of a save. */
  shows: (key: string = scope) => frameWindow.workspaceShows(key),
  nextSeq: () => ++seq,
};
export type Lab = typeof lab;
declare global { interface Window { lab: Lab } }
window.lab = lab;
