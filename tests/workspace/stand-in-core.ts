// Stands in for src/core/view-core.ts where a test wants only the workspace: upstream's own trackers over a
// snapshot, with a plain map for the store. Carried settings, branches and the conflict rules are the real
// one's business.
import { keyFromParts, scopeKey } from '#up/host-state.js';
import { attachScene } from '#up/native-scene.js';
import { attachRivals } from '#up/native-rivals.js';
import { attachFamily } from '#up/native-family.js';
import { attachRelations } from '#up/native-relations.js';
import { attachNotebook } from '#up/native-notebook.js';
import { attachWorld } from '#up/native-world.js';
import { attachBonds } from '#up/native-bonds.js';
import { attachAbilities } from '#up/native-abilities.js';
import { attachReputation } from '#up/native-reputation.js';
import { attachSeeds } from '#up/native-seeds.js';
import { attachBody } from '#up/native-body.js';
import { attachQuests } from '#up/native-quests.js';
import { attachWriting } from '#up/native-writing.js';
import { attachDialoguePrompt } from '#up/native-dialogue.js';
import { createStoryJournal } from '#up/story-runtime.js';
import { dockSettings } from '#up/ui/world-dock.js';
import { freshChatState } from '#up/ui/workspace-state.js';
import type { BackendMessage, Snapshot, ViewCore, ViewCoreOptions } from '../../src/shared/contract';

export function createViewCore(first: Snapshot, { clientId, send }: ViewCoreOptions): ViewCore {
  const snapshot = first;
  const store = new Map(first.store.map(entry => [entry.key, { value: entry.value as string | null, rev: entry.rev }]));
  const listeners = new Set<(what: any) => void>();
  const eventSource = { on() {}, removeListener() {} };
  let writes = 0;
  const getContext = () => {
    const { context, messages, settings } = snapshot;
    const characters = context.characters.map(card => ({ name: card.name, avatar: card.id }));
    return { chat: messages, chatId: context.chatId, groupId: context.groupId, name1: context.userName, name2: characters[0]?.name,
      characters, characterId: characters.findIndex(card => card.avatar === context.characterId), extensionSettings: { radianceWithin: settings },
      eventSource, eventTypes: {}, setExtensionPrompt() {} };
  };
  const { context } = snapshot;
  const currentScope = (): string | null => scopeKey(getContext(), snapshot.context.account, snapshot.context.personaId ?? 'none');
  const workspaceScope = () => currentScope() ?? keyFromParts([context.account, 'home', '', '', '']);
  const rawStorage = {
    getItem: (key: string) => store.get(key)?.value ?? null,
    setItem: (key: string, value: string) => {
      const baseRev = store.get(key)?.rev ?? 0;
      store.set(key, { value, rev: baseRev + 1 });
      send({ type: 'rw:store-set', clientId, id: `w${++writes}`, key, value, baseRev });
    },
  };
  const freshState = () => JSON.stringify(freshChatState());
  const storage = { ...rawStorage, getItem: (key: string) => rawStorage.getItem(key) ?? (key === workspaceScope() ? freshState() : null) };
  const services = { getContext, currentScope, storage, isReleaseSelected: () => snapshot.context.presetActive };
  const patch = (change: object) => { Object.assign(snapshot.settings, change); send({ type: 'rw:settings-patch', clientId, patch: change }); return true; };
  const core: ViewCore = {
    snapshot, getContext, currentScope, workspaceScope, storage, rawStorage, freshState,
    values: () => JSON.parse(storage.getItem(workspaceScope())!).values,
    sharing: () => snapshot.settings.sharedSettings === true,
    setSharing: on => patch({ sharedSettings: on }),
    dock: () => dockSettings(snapshot.settings.dock),
    setDock: change => patch({ dock: dockSettings({ ...(snapshot.settings.dock as object), ...change }) }),
    services: {
      story: createStoryJournal(), requests: null, dialogue: null, notebook: attachNotebook(services), worldState: attachWorld(services),
      bonds: attachBonds(services), abilities: attachAbilities(services), fame: attachReputation(services), seeds: attachSeeds(services),
      body: attachBody(services), quests: attachQuests(services), palette: attachDialoguePrompt(services), scene: attachScene(services),
      rivals: attachRivals(services), family: attachFamily(services), relations: attachRelations(services), writing: attachWriting(services),
      publicContext: null, sounds: null, language: null,
    },
    refresh() {}, dispose() {}, waiting: () => false,
    take(message) { if (message.type === 'rw:store-set') store.set(message.key, { value: message.value, rev: message.baseRev }); else Object.assign(snapshot.settings, message.patch); },
    apply(message: BackendMessage) {
      if (message.type === 'rw:snapshot') Object.assign(snapshot, message.snapshot);
      if ('seq' in message) snapshot.seq = message.seq;
      if (message.type === 'rw:messages') snapshot.messages = [...snapshot.messages.slice(0, message.from), ...message.messages];
      if (message.type === 'rw:context') snapshot.context = message.context;
      if (message.type === 'rw:settings') snapshot.settings = message.settings;
      if (message.type === 'rw:generating') snapshot.generating = message.generating;
      const entries = message.type === 'rw:store' ? message.entries : message.type === 'rw:store-conflict' ? [message.entry] : [];
      for (const { key, value, rev } of entries) if (rev >= (store.get(key)?.rev ?? 0) || message.type === 'rw:store-conflict') store.set(key, { value, rev });
      for (const listener of listeners) listener('store');
      return true;
    },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  return core;
}
