// The one contract between the backend, the frontend and the workspace frame.
// Everything that crosses a boundary is declared here. Change it only with a reason, and say so.

export const IDENTIFIER = 'radiance_within';
/** The longest saved text, in characters: about what a browser's localStorage takes. Upstream saves no workspace above 4,000,000. */
export const MAX_VALUE = 5_000_000;
/** What a save that is too long is told. scripts/patches.ts gives upstream's own refusal (host-state.js) the same words. */
export const TOO_LARGE = 'Workspace too large to save. Export a copy.';

/** A chat message in the shape the upstream trackers read (SillyTavern's), built by src/compat/messages.ts. */
export interface StMessage {
  /** Lumiverse message id. Upstream ignores it; the in-chat UI needs it. */
  lumiId: string;
  is_user: boolean;
  /** Upstream's flag for a hidden message or a host note. A Lumiverse hidden message sets it. */
  is_system: boolean;
  name: string;
  /** The stored text of the active swipe exactly as Lumiverse keeps it, hidden blocks included. */
  mes: string;
  /** ISO time of the ACTIVE swipe. Upstream keys reply updates on it, so it must never change for a swipe. */
  send_date: string;
  gen_started: string;
  gen_finished: string;
  swipe_id: number;
  /** Present only where upstream needs other swipes (branches). May be omitted on the wire. */
  swipes?: string[];
  swipe_info?: { send_date: string; gen_started: string; gen_finished: string; extra?: Record<string, unknown> }[];
  /** Lumiverse character id of the speaker, or absent. Stands in for SillyTavern's avatar file name. */
  original_avatar?: string;
  extra: Record<string, unknown>;
}

export interface CharacterInfo { id: string; name: string }

/** Who and what the open chat is. `chatId: null` means no chat is open. */
export interface ChatContext {
  chatId: string | null;
  account: string;
  personaId: string | null;
  userName: string;
  /** What the persona's description says, for upstream's guess at who admires the player. Absent: nothing, or no persona. */
  personaText?: string;
  /** The character of a one-to-one chat; in a group, the member replying or null. */
  characterId: string | null;
  /** Characters of this chat (one, or a group's members), not the whole library. */
  characters: CharacterInfo[];
  groupId: string | null;
  /** chat.metadata.branched_from: the chat this one was branched from. */
  branchedFrom: string | null;
  /** Name of the preset this chat generates with. */
  presetName: string | null;
  /** Whether that preset is a Radiance Within one. The trackers only run then. */
  presetActive: boolean;
  /** Whether a binding of the chat, the character, the persona or the connection chose that preset. Absent: not known. */
  presetBound?: boolean;
  /** That preset is made of [[tags]], which only the original fills in. Absent: it is not. */
  presetTags?: true;
}

/** One persisted text value. Keys are upstream's own localStorage keys (host-state.js, preferences.js). */
export interface StoreEntry { key: string; value: string; rev: number }

/** Upstream's extensionSettings.radianceWithin, plus this port's own switches. Account-wide. */
export interface RadianceSettings {
  sharedSettings?: boolean;
  dock?: Record<string, unknown>;
  /** The regex script that keeps hidden blocks out of Lumiverse's memory, and the pattern last written into it. Set by the backend only. */
  memoryScript?: { id: string; find: string };
  [key: string]: unknown;
}

export interface Snapshot {
  seq: number;
  context: ChatContext;
  messages: StMessage[];
  store: StoreEntry[];
  settings: RadianceSettings;
  generating: boolean;
  /**
   * There while `generating` is true. `writing`: the lumiId of the message the reply is written into; null when that is
   * none a page shows as unfinished (a swipe made in the background). A new reply's message is left out of the chat until
   * it has text.
   */
  running?: { type: string; writing: string | null };
  /** Keys whose newest text could not be written to disk yet. The backend goes on trying. */
  unsaved?: string[];
  /** What the chat runs on, or would start over from, while it has no readable save of its own. The backend's text; a page takes it over. */
  fresh?: string;
}

/** One slice of a message that is too long to go as one (src/shared/parts.ts). Both directions. */
export interface PartMessage { type: 'rw:part'; id: string; index: number; count: number; text: string }
/** This part arrived. -1: its beginning is not here, send it all again. */
export interface PartAnswer { type: 'rw:part-ok'; id: string; index: number }

/** Backend to frontend, and relayed unchanged from the frontend to the workspace frame. */
export type BackendMessage =
  /** `ask`: the question it answers. Absent when the backend sends it by itself. */
  | { type: 'rw:snapshot'; snapshot: Snapshot; ask?: string }
  /** Replaces the chat from index `from` on: chat = [...chat.slice(0, from), ...messages]. */
  | { type: 'rw:messages'; chatId: string; seq: number; from: number; messages: StMessage[] }
  | { type: 'rw:context'; chatId: string | null; seq: number; context: ChatContext }
  /**
   * `value: null` removes the key. `origin` is the clientId whose write this confirms: the backend has it, but it
   * is not on disk yet. `saved`: it is on disk now, after a rw:store-failed.
   */
  | { type: 'rw:store'; seq: number; entries: { key: string; value: string | null; rev: number }[]; origin?: string; saved?: true }
  /** A write whose baseRev was stale. The receiver takes `entry` as the truth and tells the person. */
  | { type: 'rw:store-conflict'; id: string; origin: string; entry: { key: string; value: string | null; rev: number } }
  /**
   * A write by `origin` was refused, or could not be written to disk yet. In the second case the backend goes on
   * trying, and a rw:store with `saved` follows once it is done. Sent to every page that shows the chat, once per write.
   */
  | { type: 'rw:store-failed'; origin: string; key: string; error: string }
  /** `answers`: on the copy to the page that sent the patch of that id: it is dealt with, and `settings` is what counts, taken or not. */
  | { type: 'rw:settings'; seq: number; settings: RadianceSettings; answers?: string }
  /** Upstream's onUpdate. Only the workspace answers to it, by reading its status again. */
  | { type: 'rw:updated'; chatId: string }
  /** `writing`: as in Snapshot.running. It comes again, still generating, when another reply begins or the message is known only then. */
  | { type: 'rw:generating'; chatId: string; generating: boolean; generationType: string; writing?: string | null }
  | { type: 'rw:reply'; id: string; ok: true; value: unknown }
  | { type: 'rw:reply'; id: string; ok: false; error: string }
  /** The question arrived; its snapshot follows. This one and the parts stay between the client and the backend. */
  | { type: 'rw:hello-ok'; ask: string }
  | PartMessage | PartAnswer;

/** Things only the backend can do. Args and results are JSON. */
export interface BackendCalls {
  /** Upstream readActiveLore: { books: [...] } for Abilities and story currencies. */
  readActiveLore: { args: []; result: { books: unknown[] } };
  /**
   * Adds the preset if it is missing (or restores it) and returns upstream's useRelease states.
   * `presetId` is the preset for the frontend to select: a backend cannot choose the active one.
   */
  useRelease: { args: [{ restore?: boolean; name?: string }]; result: { state: string; presetId?: string } };
  presetEdited: { args: []; result: boolean };
  releaseStatus: { args: []; result: { state: string; [key: string]: unknown } };
  requestStoryUpdate: { args: [string]; result: boolean };
  queuePublicContext: { args: [unknown]; result: boolean };
  publicContextStatus: { args: []; result: unknown };
  /** What the lorebooks said of organizations for the last reply, by their names, for the page that shows what a reply receives. */
  groupLore: { args: []; result: Record<string, string> };
  /** Every card of the library, which upstream's lookupFamilyCards looks through. The context holds only this chat's. */
  cards: { args: []; result: CharacterInfo[] };
  /** A Lumiverse toast, titled "Radiance Within": upstream's toastr, which only a backend can raise here. */
  toast: { args: [{ kind: 'success' | 'warning'; text: string; duration?: number }]; result: boolean };
  /**
   * Saves the records of a chat of this user that "Continue in a new chat" has just made. True once they are on disk;
   * false, with nothing of them kept, when that fails.
   */
  saveRecords: { args: [{ chatId: string; text: string }]; result: boolean };
  /** Which declared permissions are missing, for the drawer tab to say so. */
  missingPermissions: { args: []; result: string[] };
}

export type FrontendMessage =
  /**
   * Sent on start, on every chat or persona change, and to resync after a gap in `seq`. `ask` names the question:
   * one that is said again under the same name is not answered twice. `opening`: the workspace opens on a chat that
   * was never saved, so that chat starts from the settings of now.
   */
  | { type: 'rw:hello'; clientId: string; chatId: string | null; ask?: string; opening?: true }
  /** The persona, preset, connection or a binding may be another one. Answered only by what differs. */
  | { type: 'rw:context-changed'; clientId: string }
  | { type: 'rw:store-set'; clientId: string; id: string; key: string; value: string | null; baseRev: number }
  /**
   * The newest choice wins, by when it was made. `ages`: for each key the milliseconds since it was changed, as the clocks
   * of two devices differ; absent: now. `id` names the patch for its answer.
   */
  | { type: 'rw:settings-patch'; clientId: string; patch: Partial<RadianceSettings>; id?: string; ages?: Record<string, number> }
  | { type: 'rw:call'; clientId: string; id: string; method: keyof BackendCalls; args: unknown[] }
  | PartMessage | PartAnswer;

/** A synchronous, localStorage-shaped store. The upstream code reads and writes it as if it were localStorage. */
export interface SyncStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  revOf(key: string): number;
}

/**
 * The upstream trackers over one chat, the same object in the backend, the frontend and the workspace frame.
 * `services` holds what upstream's index.js keeps in its variables of the same names, unchanged: read the
 * upstream native-*.js file for what each offers.
 */
export interface Core {
  getContext(): any;
  currentScope(): string | null;
  /** currentScope(), or the "home" scope with no chat open (the settings new chats start from). */
  workspaceScope(): string | null;
  /** The saved workspace's `values` for the open chat (defaults and carried settings applied), or null. */
  values(): Record<string, any> | null;
  /** Upstream's `settled` storage: defaults, carried settings, branches and shared settings applied. */
  storage: Pick<SyncStore, 'getItem' | 'setItem'>;
  rawStorage: Pick<SyncStore, 'getItem' | 'setItem'>;
  freshState(key?: string | null, alone?: boolean): string;
  sharing(): boolean;
  setSharing(on: boolean, key: string): boolean;
  dock(): any;
  setDock(patch: any): boolean;
  services: {
    story: any; requests: any; dialogue: any; notebook: any; worldState: any; bonds: any; abilities: any; fame: any;
    seeds: any; rooms: any; body: any; quests: any; palette: any; scene: any; rivals: any; family: any; relations: any; writing: any;
    publicContext: any; sounds: any; language: any;
  };
  /** Settings or workspace changed: every service re-reads what it caches. */
  refresh(): void;
  dispose(): void;
}

/** A Core fed by BackendMessages instead of by Spindle. Used by the frontend and by the workspace frame. */
export interface ViewCore extends Core {
  readonly snapshot: Snapshot;
  /** Applies one backend message. Returns false when a gap in `seq` was found and the caller must send rw:hello. */
  apply(message: BackendMessage): boolean;
  /** Called after the chat, the store, the settings or the context changed, whoever changed it. */
  onChange(listener: (what: 'chat' | 'messages' | 'store' | 'settings' | 'context' | 'generating') => void): () => void;
  /** A write made in the workspace frame. It counts here at once and is kept like this page's own; the caller sends it. */
  take(message: Extract<FrontendMessage, { type: 'rw:store-set' | 'rw:settings-patch' }>): void;
  /** Whether anything written here is not confirmed by the backend yet. */
  waiting(): boolean;
}
export interface ViewCoreOptions {
  clientId: string;
  /** Sends a store write or a settings change towards the backend. */
  send(message: FrontendMessage): void;
}

/** What the frontend modules work with (src/frontend/client.ts). */
export interface RadianceClient {
  readonly clientId: string;
  /** Null until the snapshot of the open chat came: at the start, and again from a change of chat until then. */
  readonly core: ViewCore | null;
  onChange: ViewCore['onChange'];
  call<M extends keyof BackendCalls>(method: M, ...args: BackendCalls[M]['args']): Promise<BackendCalls[M]['result']>;
  /**
   * Every backend message in one piece, for relaying to the workspace frame. Snapshots and settings have the writes of
   * this page in them that the backend has not confirmed yet.
   */
  onBackendMessage(listener: (message: BackendMessage) => void): () => void;
  /**
   * The workspace's messages go through here: its writes are taken into this page's copy and sent under this page's id,
   * and its question after a gap is this page's own. The one of its opening goes as it is.
   */
  send(message: FrontendMessage): void;
  /** ViewCore.waiting of this page, also while `core` is null. */
  waiting(): boolean;
  /** A save made in the workspace, or by hand on the page, was refused: somebody else saved first. */
  onRefused(listener: (key: string) => void): () => void;
  /** The save of `key` that this page has just made was a person's own act, so onRefused tells of it too. */
  byHand(key: string): void;
  dispose(): void;
}
