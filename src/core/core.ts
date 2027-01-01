// The upstream trackers over one chat: what upstream's index.js (mountHost) builds, without its page.
// The storage rules are ported from there line by line; names are kept so the two can be compared.
//
// Left out, because Lumiverse needs none of it: renamed chats and their waiting workspaces, Dev mode, the
// live preset, and Continue's rewritten dates (extra.radiance_origin): Lumiverse keeps a swipe's date.
import type { ChatContext, Core, RadianceSettings, StMessage, SyncStore } from '../shared/contract';
import { createCompat, type ChatLore, type Compat } from '../compat/context';
import { keyFromParts, scopeKey, scopeParts } from '#up/host-state.js';
import { keepOwnSettings, keepStarts, preferencesKey, preferencesOf, sameSettings, shareSettings, withPreferences, withStarts } from '#up/preferences.js';
import { branchLeft, branchValues } from '#up/chat-branch.js';
import { freshChatState, normalizeState } from '#up/ui/workspace-state.js';
import { dockSettings } from '#up/ui/world-dock.js';
import { createStoryJournal } from '#up/story-runtime.js';
import { createStoryRequests } from '#up/story-runtime-requests.js';
import { createPublicContext } from '#up/story-runtime-context.js';
import { attachDialogue, attachDialoguePrompt } from '#up/native-dialogue.js';
import { attachSounds } from '#up/native-sounds.js';
import { attachLanguage } from '#up/native-language.js';
import { attachNotebook } from '#up/native-notebook.js';
import { attachWorld } from '#up/native-world.js';
import { attachBonds } from '#up/native-bonds.js';
import { attachAbilities } from '#up/native-abilities.js';
import { attachReputation } from '#up/native-reputation.js';
import { attachRooms } from '#up/native-rooms.js';
import { attachSeeds } from '#up/native-seeds.js';
import { attachBody } from '#up/native-body.js';
import { attachQuests } from '#up/native-quests.js';
import { attachScene } from '#up/native-scene.js';
import { attachRivals } from '#up/native-rivals.js';
import { attachFamily } from '#up/native-family.js';
import { attachRelations } from '#up/native-relations.js';
import { attachWriting } from '#up/native-writing.js';

export interface CoreOptions {
  store: SyncStore;
  /** The live chat: one array for as long as the core lives, changed in place. */
  chat: StMessage[];
  context(): ChatContext;
  /** The live settings object. */
  settings(): RadianceSettings;
  /** settings() was changed in place and wants saving. */
  saveSettings(): void;
  /** A tracker has news of its own (upstream's onUpdate). */
  onUpdate?(): void;
  /** How the preset in use wants character thoughts written. Only prompts need it. */
  innerChatter?(): string;
  /** Whether story text stands on a light page: the backend has no page to look at. */
  lightPage?(): boolean;
  /** The lorebooks this chat reads. Only prompts need them. */
  lore?: ChatLore;
  onError?(event: string, error: unknown): void;
}

/** A Core with what only its owner may use. */
export interface HostCore extends Core {
  compat: Compat;
  /**
   * Another chat or persona, a save of this chat's own, or the workspace opening: nothing remembered counts any more.
   * `fresh` is what an unsaved chat then runs on, when somebody else has already worked it out.
   */
  changedOwner(fresh?: string): void;
  /** What this chat runs on, or would start over from, while it has no readable save of its own. */
  freshText(): string | undefined;
  /** A story reply came: from now on this chat keeps the settings it is played with. */
  keepPlayed(): void;
}

const strict = { strict: true, nativeMode: true };
/** Upstream's lightPage reads the colors of the page. This one has the colors it is told. */
const plainPage = (light: () => boolean) => ({
  body: null, documentElement: null,
  defaultView: { getComputedStyle: () => light() ? { color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)' } : { color: 'rgb(255, 255, 255)', backgroundColor: 'rgb(0, 0, 0)' } },
  querySelectorAll: () => [{ parentElement: null }], querySelector: () => null,
});

/** Whether a saved text is a workspace that reads. A damaged one stays, but counts as none where a start is made from it. */
export function isReadable(text: string | null): boolean {
  if (text === null) return false;
  try { normalizeState(JSON.parse(text), strict); return true; } catch { return false; }
}

export function createCore(options: CoreOptions): HostCore {
  const { store, chat, context, settings } = options;
  const compat = createCompat({ chat, context, lore: options.lore, onError: options.onError });
  const getContext = () => compat.host as any;
  const isActive = () => context().presetActive;
  const account = () => context().account;

  const currentScope = (): string | null => context().chatId === null ? null : scopeKey(getContext(), account(), context().personaId ?? 'none');
  /** The open chat, or with no chat open the settings new chats start from. */
  const workspaceScope = (): string | null => currentScope() ?? (account() && context().chatId === null ? keyFromParts([account(), 'home', '', '', '']) : null);
  const isHome = (key: unknown) => scopeParts(key)?.[1] === 'home';

  const storage = store;
  const ownPreferencesKey = (key: unknown): string | null => { const own = scopeParts(key)?.[0]; return own ? preferencesKey(own) : null; };
  function ownPreferences(key: unknown): string | null { const own = ownPreferencesKey(key); return own ? storage.getItem(own) : null; }

  // A chat whose workspace was never saved runs on what the workspace shows for it: the defaults, with the
  // settings last saved in any chat laid over them. A branch starts from the chat it was made from instead.
  // The text is kept per chat until the chat or the open workspace changes.
  let freshTexts = new Map<unknown, string>();
  const freshState = (key: string | null = currentScope(), alone = false): string => {
    if (alone) {
      const text = JSON.stringify(withPreferences(freshChatState(), ownPreferences(key)));
      try { normalizeState(JSON.parse(text), strict); return text; } catch { return JSON.stringify(freshChatState()); }
    }
    if (freshTexts.has(key)) return freshTexts.get(key)!;
    const own = ownPreferences(key);
    let prefs = own, parentValues: Record<string, any> | null = null;
    const parent = getContext().chatMetadata.main_chat, parts = scopeParts(key);
    if (parts && typeof parent === 'string' && parent && parent !== parts[3]) {
      try {
        const raw = storage.getItem(keyFromParts([...parts.slice(0, 3), parent, parts[4]]));
        if (raw !== null) { prefs = preferencesOf(raw) ?? prefs; parentValues = JSON.parse(raw)?.values ?? null; if (parentValues) keepStarts(parentValues, sharing() && own ? JSON.parse(own) : {}); }
      } catch { parentValues = null; }
    }
    const build = (base: string | null, names: string[]) => {
      const state = withPreferences(freshChatState(), base);
      for (const name of names) if (parentValues?.[name] != null && typeof parentValues[name] === typeof state.values[name] && Array.isArray(parentValues[name]) === Array.isArray(state.values[name])) state.values[name] = parentValues[name];
      if (parentValues) state.values['systems.left'] = branchLeft(parentValues, names);
      return JSON.stringify(state);
    };
    // What is carried must pass the check every save passes. A carried item that fails is left out; then
    // the settings alone, then your own carried settings, then the defaults.
    const passes = (candidate: string) => { try { normalizeState(JSON.parse(candidate), strict); return true; } catch { return false; } };
    const groups: string[][] = parentValues ? branchValues(parentValues, chat) : [];
    let text = build(prefs, groups.flat());
    if (!passes(text)) {
      const kept = groups.filter(names => passes(build(prefs, names))).flat();
      text = [build(prefs, kept), build(prefs, []), build(own, []), JSON.stringify(freshChatState())].find(passes) ?? JSON.stringify(freshChatState());
    }
    if (key) freshTexts.set(key, text);
    // Kept at once: the chat it came from goes its own way from here.
    if (parentValues && key === currentScope() && chat.length && storage.getItem(key!) === null) try { storage.setItem(key!, text); } catch { /* Read again next time. */ }
    return text;
  };

  // Without a chat the workspace opens on the settings new chats start from. Its key is never stored: a
  // save there keeps the carried settings only.
  let homeText: string | null = null, homeFrom: string | null = null;
  // One set of settings for every bot and chat, chosen on the Settings page.
  const sharing = () => settings().sharedSettings === true;
  let sharedTexts = new Map<string, { from: string; prefs: string; text: string }>();
  function sharedText(key: string, text: string | null): string | null {
    if (typeof text !== 'string' || !sharing() || !scopeParts(key)) return text;
    const prefs = ownPreferences(key), known = sharedTexts.get(key);
    if (prefs === null) return text;
    if (known?.from === text && known.prefs === prefs) return known.text;
    let result: string = shareSettings(text, prefs);
    if (result !== text) try { normalizeState(JSON.parse(result), strict); } catch { result = text; }
    if (sharedTexts.size > 20) sharedTexts.clear();
    sharedTexts.set(key, { from: text, prefs, text: result });
    return result;
  }
  // The settings a saved chat goes by. One an earlier version saved is read the way its pages read it.
  function settingsOf(text: string): string | null {
    try { return preferencesOf(JSON.stringify(normalizeState(JSON.parse(text), { nativeMode: true }))); } catch { return preferencesOf(text); }
  }
  const settled = {
    getItem(key: string): string | null {
      if (isHome(key)) {
        const prefs = ownPreferences(key);
        if (homeText === null || prefs !== homeFrom) { homeText = freshState(key, true); homeFrom = prefs; }
        return homeText;
      }
      const stored = storage.getItem(key);
      return sharedText(key, stored === null && typeof key === 'string' && key === currentScope() ? freshState(key) : stored);
    },
    setItem(key: string, value: string): void {
      const prefs = preferencesOf(value), own = ownPreferencesKey(key);
      if (isHome(key)) {
        if (prefs && own) storage.setItem(own, sharing() ? withStarts(prefs, storage.getItem(own)) : prefs);
        homeText = value; homeFrom = ownPreferences(key);
        freshTexts = new Map();
        return;
      }
      if (prefs && own && sharing()) {
        // Every chat reads these, so the chat is saved only once they are. What was changed is everyone's:
        // the chat's own settings stay in its save as they were.
        const before = storage.getItem(own), shared = withStarts(prefs, before), kept = keepOwnSettings(value, settingsOf(storage.getItem(key) ?? freshState(key)));
        storage.setItem(own, shared);
        try { storage.setItem(key, kept); } catch (error) {
          if (before !== null) try { storage.setItem(own, before); } catch { /* The newer settings stay. */ }
          throw error;
        }
        freshTexts = new Map();
        // Read back as it was saved, so the open workspace knows it.
        sharedTexts.set(key, { from: kept, prefs: shared, text: value });
        return;
      }
      // Only a changed setting reaches new chats: opening a page in an older chat saves it too.
      const last = prefs && own ? settled.getItem(key) : null;
      const same = last !== null && (preferencesOf(last) === prefs || sameSettings(settingsOf(last), prefs));
      storage.setItem(key, value);
      freshTexts = new Map();
      if (prefs && own && !same) try { storage.setItem(own, prefs); } catch { /* The chat itself was saved. */ }
    },
  };
  // On: what this chat uses becomes everyone's. Off: this chat keeps what it shows, and the others go back
  // to their own.
  function setSharing(on: boolean, key: string): boolean {
    const own = ownPreferencesKey(key);
    if (!own) return false;
    if (on === sharing()) return true;
    const text = settled.getItem(key);
    if (on) { const prefs = preferencesOf(text); if (prefs) storage.setItem(own, prefs); }
    else if (!isHome(key) && storage.getItem(key) !== null) storage.setItem(key, text!);
    settings().sharedSettings = on;
    freshTexts = new Map(); sharedTexts = new Map();
    options.saveSettings();
    return true;
  }
  function keepPlayed(): void {
    const scope = currentScope();
    if (!scope || !isActive() || storage.getItem(scope) !== null) return;
    try { const text = freshState(scope); if (storage.getItem(scope) === null) storage.setItem(scope, text); } catch { /* Tried again at the next reply. */ }
  }
  const dock = () => dockSettings(settings().dock);
  function setDock(patch: any): boolean {
    if (!patch || typeof patch !== 'object') return false;
    settings().dock = dockSettings({ ...dock(), ...patch });
    options.saveSettings();
    return true;
  }

  const story = createStoryJournal();
  // Only its currentSpeaker() is asked of it; a page paints with its own (frontend/inchat/dialogue.ts).
  const dialogue = attachDialogue({ getContext, currentScope });
  const nativeServices = { getContext, currentScope, storage: settled, isReleaseSelected: isActive, onUpdate: () => options.onUpdate?.() };
  const requests = createStoryRequests(nativeServices);
  const sounds = attachSounds(nativeServices);
  const language = attachLanguage(nativeServices);
  const notebook = attachNotebook(nativeServices);
  const worldState = attachWorld({ ...nativeServices, known: () => bonds.names() });
  const bonds: any = attachBonds({ ...nativeServices, askers: (last: number) => quests.askers(last) });
  const abilities = attachAbilities(nativeServices);
  // Where SillyTavern keeps which books are on (native-active-lore.js): here one list holds them all, in the same order.
  const importWorldInfo = async () => ({ selected_world_info: await options.lore?.books() ?? [] });
  const fame = attachReputation({ ...nativeServices, importWorldInfo });
  const seeds = attachSeeds({ ...nativeServices, importWorldInfo });
  // The rooms of the Building Layout: replies describe the one they enter, and are shown the one they are in.
  const rooms = attachRooms(nativeServices);
  const body = attachBody(nativeServices);
  const quests = attachQuests(nativeServices);
  const palette = attachDialoguePrompt({ ...nativeServices, document: plainPage(() => options.lightPage?.() === true) });
  const scene = attachScene({ ...nativeServices, innerChatter: () => options.innerChatter?.() ?? '' });
  const rivals: any = attachRivals({ ...nativeServices, readFamily: () => family.read() });
  const family: any = attachFamily(nativeServices);
  const relations = attachRelations(nativeServices);
  const writing = attachWriting(nativeServices);
  const publicContext = createPublicContext({ ...nativeServices, readWorld: () => story.read(chat, requests.receiptFor).world });
  const services = { story, requests, dialogue, notebook, worldState, bonds, abilities, fame, seeds, rooms, body, quests, palette, scene, rivals, family, relations, writing, publicContext, sounds, language };

  let read: { text: string; values: Record<string, any> | null } | null = null;
  function values(): Record<string, any> | null {
    const scope = currentScope(), text = scope ? settled.getItem(scope) : null;
    if (text === null) return null;
    if (read?.text !== text) {
      let found = null;
      try { found = JSON.parse(text)?.values; } catch { /* Kept as it is, and shown as unreadable by the workspace. */ }
      read = { text, values: found && typeof found === 'object' ? found : null };
    }
    return read.values;
  }
  function refresh(): void {
    for (const service of [sounds, language, notebook, worldState, bonds, abilities, fame, rivals, family, relations, quests, seeds, rooms, writing]) service.refresh();
  }
  return {
    getContext, currentScope, workspaceScope, values, freshState, sharing, setSharing, dock, setDock, services, refresh, keepPlayed, compat,
    storage: settled, rawStorage: storage,
    changedOwner(fresh) { freshTexts = new Map(fresh === undefined ? [] : [[currentScope(), fresh]]); refresh(); },
    freshText() { const scope = currentScope(); return scope && !isReadable(storage.getItem(scope)) ? freshState(scope) : undefined; },
    dispose() { for (const service of Object.values(services)) (service as any).dispose?.(); },
  };
}
