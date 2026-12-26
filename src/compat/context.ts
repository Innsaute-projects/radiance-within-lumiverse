// What SillyTavern.getContext() gives, as far as the upstream modules in this port read it.
import type { ChatContext, RadianceSettings, StMessage } from '../shared/contract';
import { olderReleaseNames, releaseName, releaseNames } from '#up/release/contract.js';

export type Listener = (...args: any[]) => unknown;

/** SillyTavern's event emitter: listeners take turns, each one awaited, and an error stops none of the others. */
export class EventSource {
  private lists = new Map<string, Listener[]>();
  private onces = new WeakMap<Listener, Listener>();
  constructor(private onError: (event: string, error: unknown) => void = () => {}) {}
  private list(event: string): Listener[] {
    let list = this.lists.get(event);
    if (!list) this.lists.set(event, list = []);
    return list;
  }
  on(event: string, listener: Listener): void { this.list(event).push(listener); }
  makeLast(event: string, listener: Listener): void { this.removeListener(event, listener); this.on(event, listener); }
  makeFirst(event: string, listener: Listener): void { this.removeListener(event, listener); this.list(event).unshift(listener); }
  once(event: string, listener: Listener): void {
    const own: Listener = (...args) => { this.removeListener(event, own); return listener(...args); };
    this.onces.set(listener, own);
    this.on(event, own);
  }
  removeListener(event: string, listener: Listener): void {
    const list = this.lists.get(event), own = this.onces.get(listener), at = list ? list.findIndex(item => item === listener || item === own) : -1;
    if (at >= 0) list!.splice(at, 1);
  }
  off(event: string, listener: Listener): void { this.removeListener(event, listener); }
  async emit(event: string, ...args: any[]): Promise<void> {
    for (const listener of [...(this.lists.get(event) ?? [])]) {
      try { await listener(...args); } catch (error) { this.onError(event, error); }
    }
  }
  count(): number { return [...this.lists.values()].reduce((sum, list) => sum + list.length, 0); }
}

export const EVENT_NAMES = ['CHAT_CHANGED', 'CHAT_LOADED', 'CHAT_DELETED', 'CHAT_RENAMED', 'GROUP_CHAT_DELETED', 'PERSONA_CHANGED',
  'GENERATION_STARTED', 'GENERATION_STOPPED', 'GENERATION_ENDED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED',
  'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED', 'CHAT_COMPLETION_PROMPT_READY', 'CHAT_COMPLETION_SETTINGS_READY',
  'OAI_PRESET_CHANGED_AFTER'] as const;
export type EventName = typeof EVENT_NAMES[number];
export const eventTypes = Object.freeze(Object.fromEntries(EVENT_NAMES.map(name => [name, name.toLowerCase()]))) as Readonly<Record<EventName, string>>;

/** SillyTavern's extension prompt slots: position 1 is "in chat", role 0 is "system". */
export interface PromptSlot { value: string; position: number; depth: number; role: number; filter?: () => unknown }

export interface CompatOptions {
  chat: StMessage[];
  context(): ChatContext;
  settings(): RadianceSettings;
  /** The settings object was changed in place. */
  saveSettings(): void;
  onError?(event: string, error: unknown): void;
}

/** The names of the preset upstream goes by. A renamed copy of ours is still ours, and a stranger's never is. */
function presetFor({ presetActive, presetName }: ChatContext): string | null {
  const known = [...releaseNames, ...olderReleaseNames].includes(presetName);
  if (presetActive) return known ? presetName : releaseName;
  return known ? null : presetName;
}

export function createCompat({ chat, context, settings, saveSettings, onError }: CompatOptions) {
  const eventSource = new EventSource(onError), slots = new Map<string, PromptSlot>();
  const characters = () => context().characters.map(({ id, name }) => ({ avatar: id, name, data: {} }));
  const speaker = () => { const { characterId, characters: all } = context(), at = all.findIndex(item => item.id === characterId); return at < 0 ? undefined : at; };
  const names = { user: () => context().userName, char: () => { const all = context().characters; return (all[speaker() ?? 0] ?? all[0])?.name ?? ''; } };
  const host = {
    chat, eventSource, eventTypes, event_types: eventTypes,
    mainApi: 'openai',
    streamingProcessor: null,
    powerUserSettings: {},
    get chatId() { return context().chatId ?? undefined; },
    get name1() { return names.user(); },
    get name2() { return names.char(); },
    get characters() { return characters(); },
    // SillyTavern gives the place in the list, not the id.
    get characterId() { return speaker(); },
    get groupId() { return context().groupId; },
    get groups() { const { groupId, characters: all } = context(); return groupId === null ? [] : [{ id: groupId, name: '', members: all.map(item => item.id) }]; },
    get chatMetadata() { const { branchedFrom } = context(); return branchedFrom ? { main_chat: branchedFrom } : {}; },
    get extensionSettings() { return { radianceWithin: settings() }; },
    get chatCompletionSettings() { return { preset_settings_openai: presetFor(context()) ?? undefined, prompts: [], prompt_order: [] }; },
    getPresetManager: () => ({ getSelectedPresetName: () => context().presetName ?? undefined, getAllPresets: () => [] }),
    saveSettingsDebounced: () => saveSettings(),
    /**
     * The macros this side knows better than Lumiverse would; the others it fills itself (UserSession.macros).
     * upTo: the message the reply goes into, when it is one that is replaced, does not count (SillyTavern's
     * getLastMessageId).
     */
    substituteParams: (text: unknown, upTo = chat.length) => {
      const told = chat.slice(0, upTo);
      const lastOf = (user?: boolean) => told.findLast(message => user === undefined || (message.is_user === user && !message.is_system))?.mes ?? '';
      const group = () => context().groupId === null ? names.char() : context().characters.map(item => item.name).join(', ');
      const values: Record<string, () => string> = {
        user: names.user, char: names.char, bot: names.char, group, charifnotgroup: group,
        lastmessage: () => lastOf(), lastmessageid: () => told.length ? String(told.length - 1) : '',
        lastusermessage: () => lastOf(true), lastcharmessage: () => lastOf(false),
      };
      return String(text ?? '').replace(/\{\{\s*(user|char|group|charIfNotGroup|lastMessage|lastMessageId|lastUserMessage|lastCharMessage)\s*\}\}|<(user|char|bot)>/gi,
        (_, macro?: string, tag?: string) => values[(macro ?? tag)!.toLowerCase()]!());
    },
    setExtensionPrompt(name: string, value: string, position: number, depth: number, _scan = false, role = 0, filter?: () => unknown) {
      if (value) slots.set(name, { value: String(value), position, depth, role, filter }); else slots.delete(name);
    },
  };
  return { host, eventSource, slots, emit: (event: EventName, ...args: any[]) => eventSource.emit(eventTypes[event], ...args) };
}
export type Compat = ReturnType<typeof createCompat>;

/**
 * SillyTavern's getExtensionPrompt: every slot that goes into the chat right at its end as the system, in the
 * order of the slots' names. There they are one text, joined by line breaks; UserSession.macros joins them
 * here, which needs to know where each one ends.
 */
export async function storyInstructions({ slots, host }: Compat, upTo?: number): Promise<string[]> {
  const values: string[] = [];
  for (const name of [...slots.keys()].sort()) {
    const slot = slots.get(name);
    if (!slot || slot.position !== 1 || slot.depth !== 0 || slot.role !== 0) continue;
    if (slot.filter && !await slot.filter()) continue;
    if (slot.value.trim()) values.push(slot.value.trim());
  }
  return values.map(value => host.substituteParams(value, upTo));
}
