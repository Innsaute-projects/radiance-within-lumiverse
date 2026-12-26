// "Continue in a new chat" (upstream next-chat.js, continueInNewChat): the story goes on in a fresh chat of the same
// character, with its last replies as they are and everything tracked; the old chat is only read.
//
// What Lumiverse forces is here, and only here. Extensions have no call that makes a chat, so the page asks
// Lumiverse's own routes, signed in as the player, as the original asks SillyTavern's. The id of the new chat is
// only known once it is there, so its records are saved right after it is made, and before it is opened.
// There is no Summaryception, so `summaries` of the plan is always 0 and its memory is not carried over.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { nextChatPlan, nextName, startOf } from '#up/next-chat.js';
import { movedPlaces } from '#up/ui/message-place.js';
import { normalizeState } from '#up/ui/workspace-state.js';
import type { RadianceClient } from '../shared/contract';

// Upstream's words, with Lumiverse's where it names SillyTavern or the browser as the place of saves.
const NOT_ONE = 'Open a chat with one character first.';
const BUSY = 'Wait until the reply is finished.';
const NO_ANSWER = 'Lumiverse did not answer. Check that it is still running.';
const NOT_SAVED = 'The new chat could not be saved. This chat is as it was.';
const GOES_ON = 'Your story goes on here. The old chat is still in your chat list.';
// The port's own, for what the original cannot get into.
const leftStanding = (name: string) => `The new chat could not be finished, but “${name}” is in your chat list. Do not go on there: what was tracked may be missing. This chat is as it was.`;
const sharesAudio = (name: string) => `The new chat could not be finished, but “${name}” is in your chat list. What was tracked may be missing there. Do not delete it: this chat’s audio would go with it.`;
const findIt = (name: string) => `Your story goes on in “${name}”. You find it in your chat list.`;

/** In the new chat's metadata until it is finished: which attempt made it. */
const ATTEMPT = 'radiance_within_new_chat';

/** How long each request may take, so that the whole of it always ends by itself: the frame waits for it without a limit. */
const REQUEST_LIMIT = 30_000, IMPORT_LIMIT = 60_000;

/**
 * What a chat keeps about itself that does not go along (as SillyTavern's timedWorldInfo does not): what counts
 * messages or replies, what an index built from the old chat's messages says, and what ties this very chat to
 * something outside it.
 */
const LEFT_BEHIND = ['wi_state', 'loom_last_summarized_at', 'cortex_rebuild_state', 'ltcm_config_hash',
  'multiplayer', 'multiplayer_room_id', 'joined_room', '_lumiverse_source_filename'];

/** A message as Lumiverse's export gives it, as far as its import reads it. */
interface Exported {
  id: string; is_user: boolean; name: string; content: string; send_date: number;
  swipes: string[]; swipe_dates: number[]; swipe_id: number; extra: Record<string, unknown>;
}
interface Export { chat: { name?: string; metadata?: Record<string, any> }; messages: Exported[] }

const audio = (item: any): boolean => item?.type === 'audio';
const hasAudio = ({ extra }: Exported): boolean => Array.isArray(extra?.attachments) && extra.attachments.some(audio);

type Request = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * The preset bound to the old chat, if it has one of its own, is bound to the new chat too, block switches included:
 * in the original the new chat runs on the same preset. A branch in Lumiverse does not take a binding along.
 * Resolves to what takes it away again, as Lumiverse keeps a binding when its chat is deleted.
 */
async function takeBinding(request: Request, from: string, to: string): Promise<() => Promise<unknown>> {
  const at = (id: string) => `/api/v1/preset-profiles/chat/${encodeURIComponent(id)}`;
  const old = await request(at(from), { cache: 'no-cache' });
  if (old.status === 404) return async () => {};
  if (!old.ok) throw new Error(`The preset binding of the chat: ${old.status}`);
  const { preset_id, block_states, prompt_variables, linked_to_defaults } = await old.json() as Record<string, unknown>;
  const remove = () => request(at(to), { method: 'DELETE' }).catch(error => console.warn('[Radiance Within] A preset binding stays behind.', error));
  try {
    const made = await request(at(to), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preset_id, block_states: block_states ?? {}, prompt_variables, linked_to_defaults }) });
    if (!made.ok) throw new Error(`The preset binding of the new chat: ${made.status}`);
  } catch (error) {
    // Lumiverse may have made it and only its answer got lost.
    await remove();
    throw error;
  }
  return remove;
}

export interface NextChat {
  ctx: SpindleFrontendContext;
  client: RadianceClient;
  /** The workspace with everything the replies said taken into its records. */
  state: any;
  /** How many replies go along. */
  count: number;
  /** False once the window that asked is closed. */
  wanted(): boolean;
  /** Closes that window, when the new chat is there but could not be opened: it closes by itself when it is. */
  close?(): void;
  /** For tests. */
  request?: Request;
  /** The chat as `state` knows it (asIs), when that was before now. */
  since?: string;
}

/** The open chat's texts, to see whether anything was written, edited or deleted. */
const asIs = (client: RadianceClient): string => JSON.stringify(client.core?.getContext().chat.map((message: any) => [message.lumiId, message.swipe_id, message.mes]) ?? null);

/** The chats whose new one is being made, and whether the window that asked for it still stands. */
const running = new Map<string, { job: Promise<string>; wanted(): boolean }>();
/** continueInNewChat, asked a second time for the same chat while it runs, makes one new chat and not two. */
export function continueChat(asked: NextChat): Promise<string> {
  const id = asked.client.core?.snapshot.context.chatId;
  if (!id) return continueInNewChat(asked);
  const before = running.get(id);
  if (before?.wanted()) return before.job;
  // One whose window was closed takes back what it made. The next one waits for that.
  const since = asIs(asked.client);
  const job = (before ? before.job.then(() => {}, () => {}).then(() => continueInNewChat({ ...asked, since })) : continueInNewChat(asked))
    .finally(() => { if (running.get(id)?.job === job) running.delete(id); });
  running.set(id, { job, wanted: asked.wanted });
  return job;
}

/** Resolves to the new chat's name; throws with a message for the person, which says it when a chat was made all the same. */
export async function continueInNewChat({ ctx, client, state, count, wanted, close, request = (url, init) => fetch(url, init), since = asIs(client) }: NextChat): Promise<string> {
  const timed: Request = (url, init) => request(url, { ...init, signal: AbortSignal.timeout(url === '/api/v1/chats/import' ? IMPORT_LIMIT : REQUEST_LIMIT) });
  const core = client.core, context = core?.snapshot.context, plan = core ? nextChatPlan(core.getContext()) : null;
  if (!plan || !context?.chatId || context.groupId !== null || !context.characterId) throw new Error(NOT_ONE);
  const { chatId, characterId } = context;
  // Also when something was written, edited or deleted since: the new chat would not have it.
  const busy = () => !wanted() || client.core?.snapshot.context.chatId !== chatId || client.core.snapshot.generating || asIs(client) !== since;
  if (busy()) throw new Error(client.core?.snapshot.generating ? BUSY : NOT_SAVED);
  // Our copy of the chat. Its numbers are the ones the records hold.
  const chat = core!.getContext().chat, from = startOf(chat, Math.max(1, count || 0)), length = chat.length;
  const startId = chat[from]?.lumiId;

  async function ask(path: string, method = 'GET', body?: unknown): Promise<any> {
    const answer = await timed(`/api/v1/chats/${path}`, { method, cache: 'no-cache', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    if (!answer.ok) throw new Error(`${method} chats/${path}: ${answer.status}`);
    return answer.json();
  }
  const chatPath = (id: string, rest = '') => `${encodeURIComponent(id)}${rest}`;

  let old: Export, name: string, known: string[];
  const chatsNow = async (): Promise<{ id: string; name?: string }[]> => { const chats = await ask(`character-chats/${encodeURIComponent(characterId)}`); if (!Array.isArray(chats)) throw new Error('No list of chats.'); return chats; };
  try {
    const [exported, chats] = await Promise.all([ask(chatPath(chatId, '/export')), chatsNow()]);
    known = chats.map(item => item.id);
    old = exported as Export;
    name = nextName(old.chat.name || context.characters.find(item => item.id === characterId)?.name || '', chats.map(item => String(item?.name ?? '')));
  } catch (error) {
    console.warn('[Radiance Within] The chat could not be read.', error);
    throw new Error(NO_ANSWER);
  }

  // By id: the two copies of the chat need not count alike (a reply that is just being made is left out of ours).
  const start = old.messages.findIndex(message => message.id === startId);
  if (start < 0) throw new Error(NOT_SAVED);
  const taken = old.messages.slice(start);
  const messages = taken.map(({ is_user, name, content, send_date, swipes, swipe_dates, swipe_id, extra }) =>
    ({ is_user, name, content, send_date, swipes, swipe_dates, swipe_id, extra }));
  const text = JSON.stringify(normalizeState({ ...state, values: movedPlaces(state.values, from, length) }, { nativeMode: true }));

  // As a branch in Lumiverse takes it (createChatBranchRows): the chat's own settings go along. What makes it a branch
  // is written last, once its records are there: a branch without them would take the old chat's, whose numbers are
  // other ones. A chat left behind halfway is an ordinary one, which reads its own replies.
  const attempt = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const metadata: Record<string, any> = { ...old.chat.metadata, [ATTEMPT]: attempt };
  for (const key of [...LEFT_BEHIND, 'branched_from', 'branch_at_message']) delete metadata[key];
  const goesAlong = (id: unknown) => taken.findIndex(message => message.id === id);
  // Where the history the model is sent begins. It gets the id its message has in the new chat, which only that
  // chat can tell.
  const anchor = goesAlong(metadata.context_history_anchor_message_id);
  delete metadata.context_history_anchor_message_id;
  // Which message the chat's variables were last taken from. Lumiverse's import finds that one again by itself.
  const owner = metadata._swipe_variable_state?.messageId;
  if (owner && goesAlong(owner) < 0) delete metadata._swipe_variable_state;

  if (busy()) throw new Error(NOT_SAVED);
  let made: string | null = null, unbind: (() => Promise<unknown>) | null = null;
  /**
   * Takes the new chat away again; when it is left standing, resolves to what to say of it. Lumiverse deletes a chat's audio files with it, also
   * those another chat's messages name (chats.service.ts, cleanupMessageAttachments), so its messages let go of them
   * first: by the edit of a message, which deletes no file.
   */
  async function undo(): Promise<string | null> {
    // The import may have been done and only its answer lost. Another device can have made a chat of the same name.
    if (!made) try {
      for (const { id } of (await chatsNow()).filter(item => item.name === name && !known.includes(item.id))) {
        if ((await ask(chatPath(id, '/export')) as Export).chat.metadata?.[ATTEMPT] === attempt) made = id;
      }
    } catch { /* then nobody knows of one */ }
    if (!made) return null;
    if (taken.some(hasAudio)) try {
      const copy = await ask(chatPath(made, '/export')) as Export;
      for (const message of copy.messages.filter(hasAudio)) {
        const extra = { ...message.extra, attachments: (message.extra.attachments as unknown[]).filter(item => !audio(item)) };
        await ask(chatPath(made, `/messages/${encodeURIComponent(message.id)}`), 'PUT', { extra });
      }
    } catch (error) {
      console.warn('[Radiance Within] The new chat stays, with its audio.', error);
      return sharesAudio(name);
    }
    await unbind?.();
    try { await ask(chatPath(made), 'DELETE'); } catch (error) {
      console.warn('[Radiance Within] The new chat could not be taken away again.', error);
      return leftStanding(name);
    }
    return null;
  }
  try {
    const answer = await ask('import', 'POST', { character_id: characterId, chat: { name, metadata }, messages });
    made = String(answer.chat_id);
    unbind = await takeBinding(timed, chatId, made);
    if (!await client.call('saveRecords', { chatId: made, text })) throw new Error('The records could not be saved.');
    const branch: Record<string, unknown> = { branched_from: chatId, branch_at_message: old.messages.at(-1)!.id, [ATTEMPT]: null };
    if (anchor >= 0) branch.context_history_anchor_message_id = (await ask(chatPath(made, '/export')) as Export).messages[anchor]!.id;
    await ask(chatPath(made, '/metadata'), 'PATCH', branch);
    // What was written since the export would be missing.
    if (busy()) throw new Error('The chat changed.');
  } catch (error) {
    console.warn('[Radiance Within] The new chat was not made.', error);
    throw new Error(await undo() ?? NOT_SAVED);
  }

  const say = (words: string) => void client.call('toast', { kind: 'success', text: words, duration: 9000 }).catch(error => console.warn('[Radiance Within] Could not say that the story goes on.', error));
  try {
    // As Lumiverse's own links open a chat, without loading the page again. The workspace closes for it, so a
    // message of Lumiverse's says where the player is.
    await ctx.host.surfaces!.invoke({ kind: 'route', id: '/chat/:chatId' }, { chatId: made! });
    say(GOES_ON);
  } catch (error) {
    // The chat is there, with everything: only the player has to open it.
    console.warn('[Radiance Within] The new chat could not be opened.', error);
    say(findIt(name));
    close?.();
  }
  return name;
}
