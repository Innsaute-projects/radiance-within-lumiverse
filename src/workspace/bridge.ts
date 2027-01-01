// The bridge upstream's page (ui/main.js) works through: the one host-state.js builds, wired as index.js wires
// it (addFrame), but over the core inside this frame. So every read and save stays synchronous.
import { openWorkspace } from '#up/host-state.js';
import { nextChatPlan } from '#up/next-chat.js';
import { lookupFamilyCards } from '#up/family-identity.js';
import type { BackendMessage, ViewCore } from '../shared/contract';
import { savesMatter, type CallMethod, type Calls, type ChatPage } from './messages';

export interface BridgeHost {
  call<M extends CallMethod>(method: M, ...args: Calls[M]['args']): Promise<Calls[M]['result']>;
  /** Save & Close. The page's own question about unsaved edits has not been asked yet. */
  close(): void;
  chatPage(): ChatPage;
  /** Upstream's notifyFrame. */
  storyUpdated(): void;
  /** An answer came in that the page would have had at once in SillyTavern. `preset`: another preset is in use. */
  statusChanged(preset: boolean): void;
}

export interface WorkspaceBridge {
  /** Upstream's bridge object, for main.js. */
  bridge: any;
  /** No chat is open: it holds the settings new chats start from. */
  home: boolean;
  /** Reads what only the backend knows, and tells the page when that changed. */
  refreshStatus(): Promise<void>;
  /** Applies one backend message to the core. */
  receive(message: BackendMessage): 'applied' | 'gap' | 'ignored';
  /** Whether the workspace was changed elsewhere since this page last read or saved it. */
  outdated(): boolean;
  /** The backend could not write this key to disk, or has now. Returns whether saving fails or works anew. */
  storeFailed(key: string): boolean;
  storeWorks(key: string): boolean;
}

// What the page asks of the open chat (index.js, CHAT_READERS). Without a chat they all answer null.
const CHAT_READERS = ['readStoryUpdates', 'requestStoryUpdate', 'queuePublicContext', 'publicContextStatus', 'currentSpeaker', 'inspectDialogue',
  'readNotebook', 'readWorldState', 'readWorldChanges', 'readBonds', 'readAbilities', 'readReputation', 'readRivals', 'readFamily', 'readRelations', 'readSeeds', 'readRooms',
  'readBody', 'readQuests', 'readColors', 'readBlocks', 'readWriting', 'readActiveLore'];

export function createBridge(core: ViewCore, host: BridgeHost): WorkspaceBridge {
  const scope = core.workspaceScope();
  if (!scope) throw new Error('No chat with an active persona is open.');
  const home = core.currentScope() === null;
  const { chatId, account, personaId } = core.snapshot.context;
  const context = () => core.snapshot.context;
  const status = () => context().presetActive ? release ?? { state: 'selected-awaiting-request' } : { state: 'not-selected' };
  const { story, requests, dialogue, notebook, worldState, bonds, abilities, fame, seeds, rooms, body, quests, palette, scene, rivals, family,
    relations, writing } = core.services;

  // The whole library: the core's context holds only the characters of this chat. Until it is here, upstream's
  // answer for a list it cannot read stands.
  let cards: { name: string; avatar: string }[] | null = null;
  if (!home) host.call('cards').then(list => { cards = list.map(card => ({ name: card.name, avatar: card.id })); }, () => {});

  // main.js reads these while it draws, so the last answers are kept here.
  let release: unknown = null;
  let publicContext: unknown = null;
  // Only the backend reads the lorebooks, for the prompt it writes.
  let groupLore: Record<string, string> = {};

  // The workspace as this page last read or saved it.
  let mine = core.storage.getItem(scope);
  const adopt = () => { mine = core.storage.getItem(scope); };
  /** What the backend could not write to disk. Until it can, every save fails, as when a browser's storage is full. */
  const failing = new Set<string>();
  const matters = (key: string) => savesMatter(core, key, scope);
  for (const key of core.snapshot.unsaved ?? []) if (matters(key)) failing.add(key);

  /** What the page was last drawn with. The context itself is no measure: it has the new preset before the page is told. */
  const facts = () => ({ status: JSON.stringify([status(), publicContext, groupLore]), preset: JSON.stringify([context().presetName, context().presetActive]) });
  let drawn = facts();

  async function refreshStatus(): Promise<void> {
    const [nextRelease, nextPublic, nextLore] = await Promise.all([
      context().presetActive ? host.call('releaseStatus').catch(() => release) : null,
      home ? null : host.call('publicContextStatus').catch(() => publicContext),
      home ? {} : host.call('groupLore').catch(() => groupLore),
    ]);
    release = nextRelease;
    publicContext = nextPublic;
    groupLore = nextLore;
    const before = drawn;
    drawn = facts();
    if (drawn.preset !== before.preset || drawn.status !== before.status) host.statusChanged(drawn.preset !== before.preset);
  }

  const readers: Record<string, unknown> = {
    readStoryUpdates: (sourceIds: string[]) => story.read(core.getContext().chat, requests.receiptFor, sourceIds),
    requestStoryUpdate: (kind: string) => host.call('requestStoryUpdate', kind),
    queuePublicContext: async (selection: unknown) => {
      const accepted = await host.call('queuePublicContext', selection);
      void refreshStatus();
      return accepted;
    },
    publicContextStatus: () => publicContext,
    lookupFamilyCards: (name: string) => cards && lookupFamilyCards({ characters: cards }, name),
    currentSpeaker: () => dialogue.currentSpeaker(),
    inspectDialogue: () => host.chatPage().dialogue,
    readNotebook: () => notebook.read(),
    readWorldState: () => worldState.read(),
    readWorldChanges: () => worldState.view()?.changes ?? null,
    readBonds: () => bonds.read(),
    readAbilities: () => abilities.read(),
    readReputation: () => ({ ...fame.read(), lore: groupLore }),
    readRivals: () => rivals.read(),
    readFamily: () => family.read(),
    readRelations: () => relations.read(),
    readSeeds: () => seeds.read(),
    readRooms: () => rooms.read(),
    readBody: () => body.read(),
    readQuests: () => quests.read(),
    readColors: () => palette.read(),
    readBlocks: () => scene.read() ?? null,
    readWriting: (window?: string, own?: string[]) => writing.read(window, own),
    readActiveLore: () => host.call('readActiveLore'),
  };

  const bridge = openWorkspace({
    key: scope,
    storage: {
      getItem: (key: string) => core.storage.getItem(key),
      setItem(key: string, value: string) {
        // Without words of its own, upstream says that the changes could not be saved and offers the export.
        if (failing.size) throw new Error('');
        core.storage.setItem(key, value);
      },
    },
    rawStorage: core.rawStorage,
    isCurrent: () => core.workspaceScope() === scope,
    readPresetName: () => context().presetName ?? undefined,
    readPresetMode: () => context().presetActive ? 'release' : null,
    readReleaseStatus: status,
    ...readers,
    useRelease: async ({ restore, name }: { restore?: boolean; name?: unknown }) => {
      const result = await host.call('useRelease', { restore, ...(typeof name === 'string' ? { name } : {}) });
      void refreshStatus();
      return result;
    },
    presetEdited: async () => context().presetActive && await host.call('presetEdited'),
    freshState: (alone: boolean) => core.freshState(scope, alone),
    closeWorkspace: () => setTimeout(host.close, 0),
    didSave: () => { adopt(); core.refresh(); },
    hasChat: !home,
    dock: () => ({ ...core.dock(), room: host.chatPage().room }),
    setDock: (patch: unknown) => core.setDock(patch),
    nextChat: () => home ? null : nextChatPlan(core.getContext()),
    // The window around this frame makes the new chat: only the chat page can ask Lumiverse for it.
    continueChat: (state: unknown, count: number) => host.call('continueChat', state, count),
    sharing: () => core.sharing(),
    setSharing: (on: boolean) => {
      const done = core.setSharing(on === true, scope);
      if (done) { adopt(); host.storyUpdated(); }
      return done;
    },
    ...(home ? Object.fromEntries(CHAT_READERS.map(name => [name, () => null])) : {}),
    // No `dev`: Dev mode is not ported, and scripts/patches.ts takes its page away.
  });

  const sameChat = (other: { chatId: string | null; account: string; personaId: string | null }) =>
    other.chatId === chatId && other.account === account && other.personaId === personaId;

  return {
    bridge,
    home,
    refreshStatus,
    outdated: () => core.storage.getItem(scope) !== mine,
    storeFailed(key) {
      if (!matters(key) || failing.has(key)) return false;
      failing.add(key);
      return failing.size === 1;
    },
    storeWorks: key => failing.delete(key) && !failing.size,
    receive(message) {
      // Another chat or persona has a workspace of its own, and this window closes for it. Until then the page
      // keeps what it shows.
      if (message.type === 'rw:snapshot' && !sameChat(message.snapshot.context)) return 'ignored';
      if (message.type === 'rw:context' && !sameChat(message.context)) return 'ignored';
      return core.apply(message) ? 'applied' : 'gap';
    },
  };
}
