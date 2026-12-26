// A core fed by the backend's messages, for the page and for the workspace frame. It keeps everything in memory:
// no storage, no network, so it also runs in a sandboxed frame.
import { MAX_VALUE, TOO_LARGE, type BackendMessage, type RadianceSettings, type Snapshot, type StMessage, type ViewCore, type ViewCoreOptions } from '../shared/contract';
import { createStore } from '../compat/store';
import { scopeParts } from '#up/host-state.js';
import { sameMessage, updateMessage } from '../compat/messages';
import { createCore } from './core';

export type ViewChange = 'chat' | 'messages' | 'store' | 'settings' | 'context' | 'generating';
export interface ViewOptions extends ViewCoreOptions {
  /** See CoreOptions.document: only for a page whose messages upstream can paint. */
  document?: any;
  /** Upstream's onUpdate: a tracker has news of its own, such as a report that can be read now. */
  onUpdate?(): void;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createViewCore(first: Snapshot, options: ViewOptions): ViewCore {
  const { clientId, send } = options;
  const snapshot: Snapshot = { ...first, messages: [], settings: structuredClone(first.settings) };
  const chat: StMessage[] = snapshot.messages;
  const listeners = new Set<(what: ViewChange) => void>();
  const tell = (what: ViewChange) => { for (const listener of [...listeners]) try { listener(what); } catch (error) { console.error('[Radiance Within]', error); } };
  let writes = 0, disposed = false;

  // A write counts here at once and is confirmed later. Until then the backend's news about its key is older
  // than what stands here; if somebody else was first, a conflict says so.
  const pending = new Set<string>();
  // Settings have no revisions. What was changed here and is not answered stays on top of what the backend says: the value
  // (null: removed), when it was changed, by a clock that goes on while a phone sleeps, and the patch that carried it last.
  const changed = new Map<string, { value: unknown; at: number; id: string | undefined }>();
  // No other core names a patch the same: the frame's share the page's client id, and each new window counts from one.
  const mark = `${clientId}:s${Math.random().toString(36).slice(2, 8)}`;
  let patches = 0;
  const sendWrite = (key: string) => send({ type: 'rw:store-set', clientId, id: `${clientId}:${++writes}`, key, value: store.getItem(key), baseRev: store.revOf(key) });
  const store = createStore(first.store, ({ key, value }) => {
    // Refused at once, as a full localStorage refuses it: the caller shows it, and nothing of it is sent.
    if (value !== null && value.length > MAX_VALUE) throw new Error(TOO_LARGE);
    pending.add(key);
    sendWrite(key);
    queueMicrotask(() => { if (!disposed) tell('store'); });
  });
  function setUnsaved(key: string, on: boolean): void {
    const keys = new Set(snapshot.unsaved);
    if (on) keys.add(key); else keys.delete(key);
    snapshot.unsaved = [...keys];
  }

  let known: RadianceSettings = structuredClone(first.settings);
  /** What the backend last said of the settings, without what stands on top of it. */
  let told: RadianceSettings = structuredClone(first.settings);
  function saveSettings() {
    const now = snapshot.settings, patch: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(now), ...Object.keys(known)])) if (!same(now[key], known[key])) patch[key] = now[key] ?? null;
    if (!Object.keys(patch).length) return;
    known = structuredClone(now);
    const id = `${mark}:${++patches}`;
    for (const [key, value] of Object.entries(patch)) changed.set(key, { value, at: Date.now(), id });
    send({ type: 'rw:settings-patch', clientId, id, patch: patch as Partial<RadianceSettings> });
    queueMicrotask(() => { if (!disposed) tell('settings'); });
  }
  const core = createCore({ store, chat, context: () => snapshot.context, settings: () => snapshot.settings, saveSettings, document: options.document, onUpdate: () => { if (!disposed) options.onUpdate?.(); } });

  /** Replaces the chat from one place on, keeping the object of every message that is still there. */
  function setMessages(from: number, messages: StMessage[]): boolean {
    const objects = new Map(chat.slice(from).map(message => [message.lumiId, message]));
    let changed = chat.length !== from + messages.length;
    const next = messages.map((message, index) => {
      const before = objects.get(message.lumiId);
      if (before && sameMessage(before, message)) { changed ||= chat[from + index] !== before; return before; }
      changed = true;
      return updateMessage(before, message);
    });
    chat.length = Math.min(chat.length, from);
    for (const message of next) chat.push(message);
    return changed;
  }
  /** The backend's settings, with what is not answered on top of them. */
  function laySettings(): boolean {
    const next = structuredClone(told);
    for (const [key, { value }] of changed) if (value === null || value === undefined) delete next[key]; else next[key] = structuredClone(value);
    if (same(snapshot.settings, next)) return false;
    snapshot.settings = next;
    known = structuredClone(next);
    return true;
  }
  function adopt(entries: { key: string; value: string | null; rev: number }[]): boolean {
    let changed = false;
    for (const { key, value, rev } of entries) {
      if (pending.has(key)) continue;
      changed ||= store.getItem(key) !== value;
      store.adopt(key, value, rev);
    }
    return changed;
  }
  function applySnapshot(next: Snapshot): void {
    const scope = core.workspaceScope(), before = snapshot.context, { generating, running } = snapshot;
    snapshot.protocol = next.protocol; snapshot.version = next.version; snapshot.seq = next.seq;
    snapshot.context = next.context; snapshot.generating = next.generating; snapshot.running = next.running; snapshot.unsaved = next.unsaved ?? [];
    for (const entry of next.store) {
      if (!pending.has(entry.key)) continue;
      // What was lost on the way is sent again; what had arrived is confirmed by standing here.
      if (entry.value === store.getItem(entry.key)) pending.delete(entry.key);
    }
    const here = new Set(next.store.map(entry => entry.key));
    const gone = store.entries().filter(entry => !here.has(entry.key)).map(({ key }) => ({ key, value: null, rev: 0 }));
    const stored = adopt([...gone, ...next.store]);
    for (const key of pending) sendWrite(key);
    for (const [key, { value }] of changed) if (same(next.settings[key] ?? null, value)) changed.delete(key);
    told = structuredClone(next.settings);
    const settings = laySettings();
    // What is left is said again, with its age. After the texts: sharing goes on only once everyone's settings are there
    // (core.ts, setSharing).
    if (changed.size) {
      const id = `${mark}:${++patches}`, now = Date.now(), patch: Record<string, unknown> = {}, ages: Record<string, number> = {};
      for (const [key, entry] of changed) { patch[key] = entry.value; ages[key] = Math.max(0, now - entry.at); entry.id = id; }
      send({ type: 'rw:settings-patch', clientId, id, patch: patch as Partial<RadianceSettings>, ages });
    }
    // With sharing switched here and not known there yet, the backend's text of an unsaved chat is not the one it will run on.
    snapshot.fresh = changed.has('sharedSettings') ? undefined : next.fresh;
    const moved = before.chatId !== next.context.chatId || scope !== core.workspaceScope();
    const messages = setMessages(0, next.messages);
    snapshot.store = store.entries();
    core.changedOwner(snapshot.fresh);
    if (moved) { tell('chat'); return; }
    if (!same(before, next.context)) tell('context');
    if (settings) tell('settings');
    if (stored) tell('store');
    if (messages) tell('messages');
    if (generating !== next.generating || !same(running, next.running)) tell('generating');
  }
  /** What an apply() of a numbered message means: 'next' in line, 'old' news from before the snapshot, or a 'gap'. */
  const order = (seq: number) => seq === snapshot.seq + 1 ? 'next' : seq <= snapshot.seq && seq > 0 ? 'old' : 'gap';

  setMessages(0, first.messages);
  // What an unsaved chat runs on is the backend's text, here as there.
  core.changedOwner(first.fresh);

  return {
    ...core,
    get snapshot() { snapshot.store = store.entries(); return snapshot; },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    take(message) {
      if (disposed) return;
      if (message.type === 'rw:store-set') {
        const { key, value, baseRev } = message;
        pending.add(key);
        // The revision the frame built on: this page may have heard of a newer one, and sending it again must not overwrite that.
        store.adopt(key, value, baseRev);
        // As the backend does: only the chat that was saved forgets what it ran on.
        if (scopeParts(key)?.[3] === snapshot.context.chatId) { snapshot.fresh = undefined; core.changedOwner(); } else core.refresh();
        tell('store');
      } else {
        const shared = core.sharing(), now = Date.now();
        for (const [key, value] of Object.entries(message.patch)) {
          const at = now - (message.ages?.[key] ?? 0), held = changed.get(key);
          // What the frame says again can be older than what was chosen here since.
          if (!held || held.at <= at) changed.set(key, { value: value ?? null, at, id: message.id });
        }
        laySettings();
        if (shared !== core.sharing()) { snapshot.fresh = undefined; core.changedOwner(); } else core.refresh();
        tell('settings');
      }
    },
    waiting: () => pending.size > 0 || changed.size > 0,
    dispose() { disposed = true; listeners.clear(); core.dispose(); },
    apply(message: BackendMessage): boolean {
      if (disposed) return true;
      if (message.type === 'rw:snapshot') { applySnapshot(message.snapshot); return true; }
      if (message.type === 'rw:generating') {
        const { generating } = message, running = generating ? { type: message.generationType || 'normal', writing: message.writing ?? null } : undefined;
        // Another reply can begin without a word of the first one's end.
        if (message.chatId === snapshot.context.chatId && (snapshot.generating !== generating || !same(snapshot.running, running))) { snapshot.generating = generating; snapshot.running = running; tell('generating'); }
        return true;
      }
      if (message.type === 'rw:store-conflict') {
        if (message.origin !== clientId) return true;
        pending.delete(message.entry.key);
        if (adopt([message.entry])) { core.changedOwner(); tell('store'); }
        return true;
      }
      if (message.type === 'rw:store-failed') { setUnsaved(message.key, true); return true; }
      if (message.type === 'rw:reply' || message.type === 'rw:hello-ok' || message.type === 'rw:part' || message.type === 'rw:part-ok') return true;
      // Only the workspace answers to it (src/workspace/boot.ts).
      if (message.type === 'rw:updated') return true;
      if (message.type === 'rw:store' && message.saved) for (const { key } of message.entries) setUnsaved(key, false);
      // Our own write came through. This counts also when the numbers do not fit, or it would wait forever.
      if (message.type === 'rw:store' && message.origin === clientId) for (const { key, value, rev } of message.entries) {
        const mine = store.getItem(key);
        store.adopt(key, mine, rev);
        if (value === mine) pending.delete(key);
      }
      const place = order(message.seq);
      if (message.type === 'rw:settings') {
        // Dealt with, taken or not: what stood on top from that patch goes, and the backend's settings count.
        if (message.answers !== undefined) for (const [key, { id }] of changed) if (id === message.answers) changed.delete(key);
        // One from before the last snapshot holds nothing newer. After a gap it does, and a snapshot follows.
        if (place !== 'old') told = structuredClone(message.settings);
        if (place === 'next') snapshot.seq = message.seq;
        const shared = core.sharing();
        if (laySettings()) {
          // Only one set for every chat, switched on or off, changes what an unsaved chat runs on.
          if (shared !== core.sharing()) { snapshot.fresh = undefined; core.changedOwner(); } else core.refresh();
          tell('settings');
        }
        return place !== 'gap';
      }
      if (place === 'gap') return false;
      if (place === 'old') return true;
      snapshot.seq = message.seq;
      if (message.type === 'rw:store') { if (adopt(message.entries)) { core.refresh(); tell('store'); } return true; }
      if (message.type === 'rw:context') {
        const scope = core.workspaceScope(), before = snapshot.context;
        // A context for another chat belongs to a snapshot that is still on its way.
        if (message.chatId !== before.chatId) return false;
        if (same(before, message.context)) return true;
        snapshot.context = message.context;
        const moved = scope !== core.workspaceScope();
        if (moved) { snapshot.fresh = undefined; core.changedOwner(); } else core.refresh();
        tell(moved ? 'chat' : 'context');
        return true;
      }
      if (message.chatId !== snapshot.context.chatId) return true;
      if (message.from > chat.length) return false;
      if (setMessages(message.from, message.messages)) { core.services.dialogue.refresh(); tell('messages'); }
      return true;
    },
  };
}
