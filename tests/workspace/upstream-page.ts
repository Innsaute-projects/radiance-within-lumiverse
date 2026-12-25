// The original in a make-believe SillyTavern: upstream's own index.js, untouched, over the same story. The browser
// test opens the workspace here and in the port, and compares the two.
import { chat, messages } from './story';

const events = new Map<string, Set<(...args: any[]) => unknown>>();
const on = (type: string, run: (...args: any[]) => unknown) => { (events.get(type) ?? events.set(type, new Set()).get(type)!).add(run); };
const eventSource = {
  on, makeFirst: on, removeListener: (type: string, run: (...args: any[]) => unknown) => { events.get(type)?.delete(run); },
  async emit(type: string, ...args: unknown[]) { for (const run of [...events.get(type) ?? []]) await run(...args); },
};
const TYPES = ['CHAT_CHANGED', 'CHAT_LOADED', 'PERSONA_CHANGED', 'GENERATION_STARTED', 'GENERATION_STOPPED', 'GENERATION_ENDED', 'MESSAGE_RECEIVED', 'MESSAGE_SENT', 'MESSAGE_EDITED',
  'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED', 'CHAT_COMPLETION_SETTINGS_READY', 'CHAT_COMPLETION_PROMPT_READY', 'OAI_PRESET_CHANGED_AFTER'];
const name = new URLSearchParams(location.search).get('preset') ?? chat.presetName;
const preset = await (await fetch(`/upstream/release/${encodeURIComponent(chat.presetName!)}.json`)).json();
const st: any = {
  chat: structuredClone(messages), chatId: chat.chatId, groupId: null, characterId: 0, name1: chat.userName, name2: 'Mira',
  characters: chat.characters.map(card => ({ name: card.name, avatar: card.id })), chatMetadata: {}, extensionSettings: {}, mainApi: 'openai',
  chatCompletionSettings: { ...preset, preset_settings_openai: name }, eventSource, eventTypes: Object.fromEntries(TYPES.map(type => [type, type.toLowerCase()])),
  saveSettingsDebounced() {}, setExtensionPrompt() {}, getPresetManager: () => ({ getSelectedPresetName: () => name }),
};
if (new URLSearchParams(location.search).has('empty')) Object.assign(st, { chat: [], chatId: undefined, characterId: undefined });
(window as any).SillyTavern = { getContext: () => st };
const { mountHost } = await import(/* the server's copy */ '/upstream/index.js' as string);
mountHost({ hostWindow: window, document, getContext: () => st, identityLoader: async () => () => ({ account: chat.account, persona: chat.personaId }) });
(window as any).original = { st, emit: (type: string, ...args: unknown[]) => eventSource.emit(type.toLowerCase(), ...args) };
