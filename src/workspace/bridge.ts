// The bridge upstream's page (ui/main.js) works through: the one host-state.js builds, wired as index.js wires
// it (addFrame), but over the core inside this frame. So every read and save stays synchronous.
import { openWorkspace } from '#up/host-state.js';
import { lookupFamilyCards } from '#up/family-identity.js';
import type { BackendCalls, BackendMessage, ViewCore } from '../shared/contract';
import type { CallMethod } from './messages';

export interface BridgeHost {
  call<M extends CallMethod>(method: M, ...args: BackendCalls[M]['args']): Promise<BackendCalls[M]['result']>;
  /** Save & Close. The page's own question about unsaved edits has not been asked yet. */
  close(): void;
  /** Something the open page may show has changed. */
  storyUpdated(): void;
}

export interface WorkspaceBridge {
  /** Upstream's bridge object, for main.js. */
  bridge: any;
  /** The key this workspace is saved under. */
  scope: string;
  /** Reads what only the backend knows, and tells the page when that changed. */
  refreshStatus(): Promise<void>;
  /** Applies one backend message to the core. */
  receive(message: BackendMessage): 'applied' | 'gap' | 'ignored';
  /** Whether the workspace was changed elsewhere since this page last read or saved it. */
  outdated(): boolean;
}

// What the page asks of the open chat (index.js, CHAT_READERS). Without a chat they all answer null.
const CHAT_READERS = ['readStoryUpdates', 'requestStoryUpdate', 'queuePublicContext', 'publicContextStatus', 'currentSpeaker', 'inspectDialogue',
  'readNotebook', 'readWorldState', 'readWorldChanges', 'readBonds', 'readAbilities', 'readReputation', 'readRivals', 'readFamily', 'readRelations', 'readSeeds',
  'readBody', 'readQuests', 'readColors', 'readBlocks', 'readWriting', 'readActiveLore'];

export function createBridge(core: ViewCore, host: BridgeHost): WorkspaceBridge {
  const scope = core.workspaceScope();
  if (!scope) throw new Error('No chat with an active persona is open.');
  const home = core.currentScope() === null;
  const { chatId, account, personaId } = core.snapshot.context;
  const context = () => core.snapshot.context;
  const { story, requests, dialogue, notebook, worldState, bonds, abilities, fame, seeds, body, quests, palette, scene, rivals, family,
    relations, writing } = core.services;

  // main.js reads these two while it draws, so the last answers are kept here.
  let release: unknown = null;
  let publicContext: unknown = null;

  // The workspace as this page last read or saved it.
  let mine = core.storage.getItem(scope);
  const adopt = () => { mine = core.storage.getItem(scope); };

  async function refreshStatus(): Promise<void> {
    const [nextRelease, nextPublic] = await Promise.all([
      context().presetActive ? host.call('releaseStatus').catch(() => release) : null,
      home ? null : host.call('publicContextStatus').catch(() => publicContext),
    ]);
    const news = JSON.stringify([nextRelease, nextPublic]) !== JSON.stringify([release, publicContext]);
    release = nextRelease;
    publicContext = nextPublic;
    if (news) host.storyUpdated();
  }

  const readers: Record<string, unknown> = {
    readStoryUpdates: (sourceIds: string[]) => story?.read(core.getContext().chat, requests?.receiptFor, sourceIds),
    requestStoryUpdate: (kind: string) => host.call('requestStoryUpdate', kind),
    queuePublicContext: async (selection: unknown) => {
      const accepted = await host.call('queuePublicContext', selection);
      void refreshStatus();
      return accepted;
    },
    publicContextStatus: () => publicContext,
    lookupFamilyCards: (name: string) => lookupFamilyCards(core.getContext(), name),
    currentSpeaker: () => dialogue?.currentSpeaker(),
    inspectDialogue: () => dialogue?.inspect(),
    readNotebook: () => notebook?.read(),
    readWorldState: () => worldState?.read(),
    readWorldChanges: () => worldState?.view()?.changes ?? null,
    readBonds: () => bonds?.read(),
    readAbilities: () => abilities?.read(),
    readReputation: () => fame?.read(),
    readRivals: () => rivals?.read(),
    readFamily: () => family?.read(),
    readRelations: () => relations?.read(),
    readSeeds: () => seeds?.read(),
    readBody: () => body?.read(),
    readQuests: () => quests?.read(),
    readColors: () => palette?.read(),
    readBlocks: () => scene?.read() ?? null,
    readWriting: (window?: string) => writing?.read(window),
    readActiveLore: () => host.call('readActiveLore'),
  };

  const bridge = openWorkspace({
    key: scope,
    storage: core.storage,
    rawStorage: core.rawStorage,
    isCurrent: () => core.workspaceScope() === scope,
    readPresetName: () => context().presetName ?? undefined,
    readPresetMode: () => context().presetActive ? 'release' : null,
    readReleaseStatus: () => context().presetActive ? release ?? { state: 'selected-awaiting-request' } : { state: 'not-selected' },
    ...readers,
    useRelease: async (options: { restore?: boolean }) => {
      const result = await host.call('useRelease', options);
      void refreshStatus();
      return result;
    },
    presetEdited: async () => context().presetActive && await host.call('presetEdited'),
    freshState: (alone: boolean) => core.freshState(scope, alone),
    closeWorkspace: () => setTimeout(host.close, 0),
    didSave: () => { adopt(); core.refresh(); },
    hasChat: !home,
    // Where the World State window fits beside the chat is for the page around this frame to know.
    dock: () => core.dock(),
    setDock: (patch: unknown) => core.setDock(patch),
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
    scope,
    refreshStatus,
    outdated: () => core.storage.getItem(scope) !== mine,
    receive(message) {
      // Another chat or persona has a workspace of its own, and this window closes for it. Until then the page
      // keeps what it shows.
      if (message.type === 'rw:snapshot' && !sameChat(message.snapshot.context)) return 'ignored';
      if (message.type === 'rw:context' && !sameChat(message.context)) return 'ignored';
      if (message.type === 'rw:reply') return 'ignored';
      return core.apply(message) ? 'applied' : 'gap';
    },
  };
}
