// What hunter B's scripts share: made-up chats in a real Lumiverse, and a check of one whole request against the port's own core.
import { connectLab, type Lab, type RecordedRequest } from '../api';
import { openPage } from '../page';
import { createCore } from '../../src/core/core';
import { createStore } from '../../src/compat/store';
import { storyInstructions } from '../../src/compat/context';
import { convertPreset, shippedPresets, checkRequest } from '../../src/backend/preset';
import { ALL_HIDDEN_TAGS } from '#up/ui/reply-blocks.js';
import { customBlockTags } from '#up/ui/reply-panels.js';
import { meguminCleanup } from '#up/release/engine-format.js';
import { RELEASES } from '#up/release/contract.js';
import holo from '#up/release/sources/Radiance Within Holo Alpha 1 - Core Engine and CoT.json';
import rays from '#up/release/sources/Radiant Rays V3.4 - Core Engine and CoT.json';

// hunt-b only: another hunter's lab has the same shape, and a mixed-up environment would spoil both.
if (process.env.LAB_NAME !== 'hunt-b' || process.env.LAB_PORT !== '7890' || process.env.LAB_FAKE_PORT !== '7891') throw new Error('Not the lab hunt-b on 7890/7891');

export type Msg = { role: string; content: any; name?: string };
export const textOf = (message: Msg): string => typeof message.content === 'string' ? message.content : Array.isArray(message.content) ? message.content.map((part: any) => part.text ?? '').join('') : '';
export const hide = (blocks: Record<string, string>, open = '<!--\n', close = '\n-->') => `\n\n${open}${Object.entries(blocks).map(([tag, body]) => `<${tag}>\n${body}\n</${tag}>`).join('\n')}${close}`;
const chatter = (preset: string | null) => meguminCleanup(((RELEASES as any[]).find(item => item.name === preset)?.id === 'builtin-radiant-rays-3.4' ? rays as any : holo as any).npc_inner_chatter ?? '').trim();

let failures = 0, passes = 0;
export const ok = (value: unknown, what: string, more = ''): boolean => { if (value) passes++; else { failures++; console.log(`  BAD  ${what}${more ? `: ${more}` : ''}`); } return !!value; };
export const done = (lab: Lab) => { console.log(`${passes} checks passed, ${failures} did not`); lab.close(); process.exit(failures ? 1 : 0); };

export async function start(presetName = 'Radiance Within Holo Alpha 1') {
  const lab = await connectLab();
  let page = await openPage(lab, null), { client } = page;
  const until = async (what: string, ready: () => unknown, seconds = 15) => { for (let n = 0; !ready(); n++) { if (n === seconds * 20) throw new Error(`${what}: not in ${seconds} seconds`); await Bun.sleep(50); } };
  await until('a page', () => client.core);
  // The persona of the private chat stays selected after import-chat.ts, and its name would stand in what is printed here.
  if (!process.env.HUNT_QUIET) { await lab.request('PUT', '/settings/activePersonaId', { value: lab.seed.personaId }); await until('the made-up persona', () => client.core?.snapshot.context.personaId === lab.seed.personaId); }
  const { presetId } = await client.call('useRelease', { name: presetName });
  await lab.request('PUT', '/settings/activeLoomPresetId', { value: presetId });
  await until('the preset', () => client.core?.snapshot.context.presetActive && client.core.snapshot.context.presetName === presetName);
  return {
    lab, until, get client() { return client; }, presetId: presetId!, presetName,
    /** A new page on this chat (openPage's own open() goes by an event the client no longer listens to). */
    async open(chatId: string) { page.close(); page = await openPage(lab, chatId); client = page.client; await until('the chat opens', () => client.core?.snapshot.context.chatId === chatId); return client.core!; },
    /** A chat made of these messages at once. [user, text] or a whole message. */
    async chat(rows: ([boolean, string] | Record<string, any>)[], name = `Hunt B ${Date.now()}`): Promise<string> {
      const at = Math.floor(Date.now() / 1000) - 3600;
      const messages = rows.map((row, index) => { const more = Array.isArray(row) ? { is_user: row[0], content: row[1] } : row; return { index_in_chat: index, name: more.is_user ? 'Kai' : 'Mira', send_date: at + index * 10, swipe_id: 0, swipes: [more.content], swipe_dates: [at + index * 10], extra: {}, ...more }; });
      const { chat_id } = await lab.request('POST', '/chats/import', { character_id: lab.seed.characterId, chat: { name, metadata: {} }, messages });
      return chat_id;
    },
    /** Changes the saved workspace of the open chat, as the workspace page does. */
    async values(edit: (values: Record<string, any>) => void) {
      const core = client.core!, scope = core.workspaceScope()!, state = JSON.parse(core.storage.getItem(scope)!);
      edit(state.values); core.storage.setItem(scope, JSON.stringify(state));
      await until('saved', () => !(core as any).waiting());
    },
    /** The preset as stored; edit it and write it back. */
    async preset(edit: (preset: any) => void) {
      const preset = await lab.request<any>('GET', `/presets/${presetId}`); edit(preset);
      await lab.request('PUT', `/presets/${presetId}`, { expected_cache_revision: preset.cache_revision, prompt_order: preset.prompt_order, prompts: preset.prompts, parameters: preset.parameters, metadata: preset.metadata });
      await Bun.sleep(500);
    },
    async restore() { await client.call('useRelease', { restore: true, name: presetName }); await this.preset(preset => { const fresh = convertPreset(shippedPresets[presetName], presetName) as any; preset.prompts = fresh.prompts; preset.parameters = fresh.parameters; }); },
    dryRun: (chatId: string, body: Record<string, unknown> = {}) => lab.request<any>('POST', '/generate/dry-run', { chat_id: chatId, connection_id: lab.seed.connectionId, persona_id: lab.seed.personaId, generation_type: 'normal', ...body }),
  };
}
export type Hunt = Awaited<ReturnType<typeof start>>;

/**
 * What the port's core tells a reply of this kind that is asked for now, from what the backend last said to the page.
 * before: how many messages of the chat the reply is told of (the one that is replaced included). unseen: the player's own last
 * message was just sent, so upstream has not seen it.
 */
export async function expected({ client }: Hunt, type: string, before: number, { unseen = false, speaker = undefined as string | undefined } = {}): Promise<string> {
  const { snapshot } = client.core!, chat = structuredClone(snapshot.messages.slice(0, before));
  const settings = structuredClone(snapshot.settings), context = { ...snapshot.context, ...(speaker ? { characterId: speaker } : {}) };
  const core = createCore({ chat, context: () => context, store: createStore(snapshot.store), settings: () => settings, saveSettings() {}, innerChatter: () => chatter(context.presetName), lightPage: () => settings.lightPage === true });
  core.changedOwner(snapshot.fresh);
  const last = unseen ? chat.pop() : undefined;
  await core.compat.emit('GENERATION_STARTED', type, {}, false);
  if (last) chat.push(last);
  const text = (await storyInstructions(core.compat, chat.length - (type === 'swipe' || type === 'regenerate' ? 1 : 0))).join('\n');
  core.dispose();
  return text;
}

/** The first line on which two texts differ, by its kind only. */
export function difference(a: string, b: string): string {
  const x = a.split('\n'), y = b.split('\n'), at = x.findIndex((line, index) => line !== y[index]), kind = (line = '(none)') => process.env.HUNT_QUIET ? line.match(/^<\/?\w+>$/)?.[0] ?? `(${line.length} characters)` : line.replace(/[:|].*/s, ':…').slice(0, 60);
  return a === b ? '' : `${a.length} and ${b.length} characters, line ${at < 0 ? x.length : at} "${kind(x[at])}" and "${kind(y[at])}"`;
}

const HIDDEN = (tags: string[]) => new RegExp(`</?(?:${[...ALL_HIDDEN_TAGS, 'NPC_Inner_Chatter', ...tags].join('|')})\\s*>`, 'i');
export interface Look { told: string; role?: string; type?: string; continued?: string; secrets?: string[]; preset?: boolean; states?: Record<string, boolean>; after?: string; quiet?: boolean; user?: string; char?: string }
/** One request, checked whole. after: words of the last message of the history, which the instruction has to follow. */
export async function look(hunt: Hunt, what: string, request: { body: { messages: Msg[] } }, { told, role = 'system', continued, secrets = [], preset = true, states = {}, after, user = 'Kai', char = 'Mira' }: Look) {
  const { messages } = request.body, texts = messages.map(textOf), tags = customBlockTags(hunt.client.core!.values()), hidden = HIDDEN(tags);
  console.log(`${what}: ${messages.length} messages, instruction expected ${told.length} characters`);
  const same = texts.flatMap((text, at) => text === told ? [at] : []), alike = texts.flatMap((text, at) => /<\/?(?:Current_|Player_|Author_Notebook|World_Update)/.test(text) && text !== told && !(continued && text.includes(continued)) ? [at] : []);
  if (told) {
    ok(same.length === 1, `${what}: the instruction is there once`, `${same.length} times; others like it at ${alike.map(at => `${at} (${messages[at]!.role}, ${difference(told, texts[at]!)})`).join('; ')}`);
    if (same.length) ok(messages[same[0]!]!.role === role, `${what}: its role`, messages[same[0]!]!.role);
    if (after && same.length) ok(texts[same[0]! - 1]?.includes(after), `${what}: it stands right after the last message`, `before it: ${messages[same[0]! - 1]?.role}, ${texts[same[0]! - 1]?.length} characters; that message is at ${texts.findIndex(text => text.includes(after))}, the instruction at ${same[0]}`);
  } else ok(!alike.length, `${what}: no instruction`, `at ${alike}`);
  texts.forEach((text, at) => {
    if (same.includes(at) || alike.includes(at)) return;
    if (continued && text.includes(continued)) return;
    ok(!hidden.test(text), `${what}: no hidden block in message ${at}`, `${messages[at]!.role}, ${text.match(hidden)?.[0]}`);
    for (const secret of secrets) ok(!text.includes(secret), `${what}: no secret in message ${at}`, `${messages[at]!.role}: ${secret}`);
  });
  if (preset) {
    const stored = await hunt.lab.request<any>('GET', `/presets/${hunt.presetId}`), result = checkRequest(stored, messages, user, char, states);
    ok(result?.ok, `${what}: every section of the preset once and in order`, JSON.stringify(result?.failed));
  }
  ok(texts.every(text => text.trim()) || messages.some(message => (message as any).partial), `${what}: no empty message`);
  return { messages, texts, at: same[0] ?? alike[0] ?? -1 };
}
export const last = (lab: Lab): Promise<RecordedRequest> => lab.lastRequest();
/** The history of a request, by kinds and lengths. */
export const outline = (messages: Msg[]) => messages.map((row, at) => `${at} ${row.role} ${textOf(row).length} ${JSON.stringify(textOf(row).slice(0, 40))}`).join('\n    ');
