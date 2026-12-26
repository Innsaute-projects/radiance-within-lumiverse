// Stands in for src/core/view-core.ts until it is written, and where a test wants only the in-chat windows: upstream's
// own trackers over a snapshot, with a plain map for the store. Conflicts, branches and carried settings are left out.
import { keyFromParts, scopeKey } from '#up/host-state.js';
import { attachAbilities } from '#up/native-abilities.js';
import { attachBody } from '#up/native-body.js';
import { attachBonds } from '#up/native-bonds.js';
import { attachDialoguePrompt } from '#up/native-dialogue.js';
import { attachQuests } from '#up/native-quests.js';
import { attachScene } from '#up/native-scene.js';
import { attachWorld } from '#up/native-world.js';
import { dockSettings } from '#up/ui/world-dock.js';
import { freshChatState } from '#up/ui/workspace-state.js';
import type { BackendMessage, Snapshot, ViewCore, ViewCoreOptions } from '../../src/shared/contract.ts';

export function createViewCore(first: Snapshot, { clientId, send }: ViewCoreOptions): ViewCore {
  let snapshot = first;
  const store = new Map(first.store.map(entry => [entry.key, entry.value]));
  const listeners = new Set<(what: any) => void>(), eventSource = { on() {}, removeListener() {} };
  const getContext = () => {
    const { context, messages, settings } = snapshot, characters = context.characters.map(card => ({ name: card.name, avatar: card.id }));
    return { chat: messages, chatId: context.chatId, groupId: context.groupId, name1: context.userName, name2: characters[0]?.name, characters,
      characterId: characters.findIndex(card => card.avatar === context.characterId), extensionSettings: { radianceWithin: settings }, eventSource, eventTypes: {}, setExtensionPrompt() {} };
  };
  const currentScope = (): string | null => snapshot.context.chatId ? scopeKey(getContext(), snapshot.context.account, snapshot.context.personaId ?? 'none') : null;
  const workspaceScope = () => currentScope() ?? keyFromParts([snapshot.context.account, 'home', '', '', '']);
  const rawStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
  const fresh = JSON.stringify(freshChatState());
  const storage = { ...rawStorage, getItem: (key: string) => rawStorage.getItem(key) ?? (key === workspaceScope() ? fresh : null) };
  const services = { getContext, currentScope, storage, isReleaseSelected: () => snapshot.context.presetActive };
  const patch = (change: object) => { snapshot.settings = { ...snapshot.settings, ...change }; send({ type: 'rw:settings-patch', clientId, patch: change }); tell('settings'); return true; };
  const tell = (what: string) => { for (const listener of listeners) listener(what); };
  const bonds = attachBonds(services);
  return {
    get snapshot() { return snapshot; }, getContext, currentScope, workspaceScope, storage, rawStorage, freshState: () => fresh,
    values: () => JSON.parse(storage.getItem(workspaceScope())!).values,
    sharing: () => false, setSharing: () => false,
    dock: () => dockSettings(snapshot.settings.dock),
    setDock: change => patch({ dock: dockSettings({ ...(snapshot.settings.dock as object), ...change }) }),
    services: { worldState: attachWorld({ ...services, known: () => bonds.names() }), bonds, abilities: attachAbilities(services), body: attachBody(services), quests: attachQuests(services), palette: attachDialoguePrompt(services), scene: attachScene(services) } as any,
    refresh() {}, dispose() {}, take() {}, waiting: () => false,
    apply(message: BackendMessage) {
      if (message.type === 'rw:snapshot') { snapshot = message.snapshot; tell('chat'); }
      if (message.type === 'rw:messages') { snapshot.messages = [...snapshot.messages.slice(0, message.from), ...message.messages]; tell('messages'); }
      if (message.type === 'rw:context') { snapshot.context = message.context; tell('context'); }
      if (message.type === 'rw:settings') { snapshot.settings = message.settings; tell('settings'); }
      if (message.type === 'rw:generating') { snapshot.generating = message.generating; snapshot.running = message.generating ? { type: message.generationType, writing: message.writing ?? null } : undefined; tell('generating'); }
      if (message.type === 'rw:store') { for (const { key, value } of message.entries) if (value === null) store.delete(key); else store.set(key, value); tell('store'); }
      return true;
    },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
