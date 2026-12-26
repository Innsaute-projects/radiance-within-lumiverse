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
const NOT_KEPT = 'Lumiverse’s storage is full, so no new chat was made. Delete chats you no longer need, then try again.';
const NOT_SAVED = 'The new chat could not be saved. This chat is as it was.';
const GOES_ON = 'Your story goes on here. The old chat is still in your chat list.';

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
  /** For tests. */
  request?: Request;
}

/** Resolves to the new chat's name; throws with a message for the person, and then nothing was made. */
export async function continueInNewChat({ ctx, client, state, count, wanted, request = (url, init) => fetch(url, init) }: NextChat): Promise<string> {
  const core = client.core, context = core?.snapshot.context, plan = core ? nextChatPlan(core.getContext()) : null;
  if (!plan || !context?.chatId || context.groupId !== null || !context.characterId) throw new Error(NOT_ONE);
  const { chatId, characterId } = context;
  const busy = () => !wanted() || client.core?.snapshot.context.chatId !== chatId || client.core.snapshot.generating;
  if (busy()) throw new Error(BUSY);
  // Our copy of the chat. Its numbers are the ones the records hold.
  const chat = core!.getContext().chat, from = startOf(chat, Math.max(1, count || 0)), length = chat.length;
  const startId = chat[from]?.lumiId;

  async function ask(path: string, method = 'GET', body?: unknown): Promise<any> {
    const answer = await request(`/api/v1/chats/${path}`, { method, cache: 'no-cache', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    if (!answer.ok) throw new Error(`${method} chats/${path}: ${answer.status}`);
    return answer.json();
  }
  const chatPath = (id: string, rest = '') => `${encodeURIComponent(id)}${rest}`;

  let old: Export, name: string;
  try {
    const [exported, chats] = await Promise.all([ask(chatPath(chatId, '/export')), ask(`character-chats/${encodeURIComponent(characterId)}`)]);
    if (!Array.isArray(chats)) throw new Error('No list of chats.');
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

  // As a branch in Lumiverse takes it (createChatBranchRows): the chat's own settings go along.
  const metadata: Record<string, any> = { ...old.chat.metadata, branched_from: chatId, branch_at_message: old.messages.at(-1)!.id };
  for (const key of LEFT_BEHIND) delete metadata[key];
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
  /** Takes the new chat away again. */
  async function undo(): Promise<void> {
    await unbind?.();
    if (made) await ask(chatPath(made), 'DELETE').catch(error => console.warn('[Radiance Within] The new chat could not be taken away again.', error));
  }
  try {
    const answer = await ask('import', 'POST', { character_id: characterId, chat: { name, metadata }, messages });
    made = String(answer.chat_id);
    unbind = await takeBinding(request, chatId, made);
    if (anchor >= 0) {
      const copy = await ask(chatPath(made, '/export')) as Export;
      await ask(chatPath(made, '/metadata'), 'PATCH', { context_history_anchor_message_id: copy.messages[anchor]!.id });
    }
    if (!await client.call('saveRecords', { chatId: made, text })) throw new Error(NOT_KEPT);
  } catch (error) {
    console.warn('[Radiance Within] The new chat was not made.', error);
    await undo();
    throw new Error((error as Error).message === NOT_KEPT ? NOT_KEPT : NOT_SAVED);
  }

  // As Lumiverse's own links open a chat, without loading the page again. The workspace closes for it, so a
  // message of Lumiverse's says where the player is.
  await ctx.host.surfaces!.invoke({ kind: 'route', id: '/chat/:chatId' }, { chatId: made });
  void client.call('toast', { kind: 'success', text: GOES_ON, duration: 9000 }).catch(error => console.warn('[Radiance Within] Could not say that the story goes on.', error));
  return name;
}
