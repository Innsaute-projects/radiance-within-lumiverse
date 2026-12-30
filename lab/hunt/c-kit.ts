// What the timing scripts of the bug hunt share (tasks/hunt/C-timing.md): a page with the preset on, stories that are
// made up, the instruction out of a request, and an oracle that works out the same instruction from nothing but the
// stored messages and saves, without any of the backend's sessions, events or queues.
import './c/guard.ts';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { connectLab, type Lab, type Message, type RecordedRequest } from '../api';
import { openPage } from './c/page';
import { DATA } from '../config';
import { createCore } from '../../src/core/core';
import { strip } from '../../src/backend/prompt';
import { createStore } from '../../src/compat/store';
import { storyInstructions } from '../../src/compat/context';
import { isStaged, toStMessage, type LumiMessage } from '../../src/compat/messages';
import holo from '../../upstream/release/sources/Radiance Within Holo Alpha 1 - Core Engine and CoT.json';
import { meguminCleanup } from '../../upstream/release/engine-format.js';
import type { ChatContext } from '../../src/shared/contract';

export const hide = (blocks: Record<string, string>) => `\n\n<!--\n${Object.entries(blocks).map(([tag, lines]) => `<${tag}>\n${lines}\n</${tag}>`).join('\n')}\n-->`;
export const world = (lines: string) => hide({ World_Update: lines });
export type Page = Awaited<ReturnType<typeof openPage>>;
export const until = async (what: string, ready: () => unknown, ms = 15_000) => { for (const end = Date.now() + ms; !await ready();) { if (Date.now() > end) throw new Error(`${what}: not in ${ms} ms`); await Bun.sleep(20); } };

let presetId = '';
/** A page on a new chat, with our preset in use. */
export async function start(name = 'Hunt C') {
  const lab = await connectLab(), chatId = await lab.newChat(name), page = await openPage(lab, chatId);
  await ready(page, chatId);
  if (!page.client.core!.snapshot.context.presetActive) {
    presetId = (await page.client.call('useRelease', {})).presetId!;
    await lab.request('PUT', '/settings/activeLoomPresetId', { value: presetId });
    await until('the preset is on', () => page.client.core?.snapshot.context.presetActive);
  } else presetId = (await lab.request('GET', '/settings/activeLoomPresetId')).value;
  return { lab, chatId, page, presetId };
}
export const ready = (page: Page, chatId: string) => until('the chat opens', () => page.client.core?.snapshot.context.chatId === chatId);
export async function extension(lab: Lab) { return (await lab.request<{ extensions: any[] }>('GET', '/spindle')).extensions.find(item => item.identifier === 'radiance_within')!; }

const textOf = (content: unknown): string => typeof content === 'string' ? content : Array.isArray(content) ? content.map((part: any) => part.text ?? '').join('') : '';
/** The trackers' instruction in a request: a system message that asks for hidden blocks. */
export function told(request: RecordedRequest): string {
  return request.body.messages.filter(item => item.role === 'system').map(item => textOf(item.content)).filter(text => /^\s*<\w+>/.test(text) && text.includes("_Update>")).join("\n====\n");
}
/** What the stored history of it still shows of hidden blocks. */
export const leaks = (request: RecordedRequest) => request.body.messages.filter(item => item.role === 'assistant' && /_Update>|<!--/.test(textOf(item.content))).length;

/** The history of a request that is not what the original's filter makes of the stored replies: '' when all is well. */
export function wrongHistory(request: RecordedRequest, rows: Message[]): string {
  // Lumiverse joins neighbours of one role, so the texts are looked for in order, and counted.
  const sent = request.body.messages.filter(item => item.role !== 'system').map(item => textOf(item.content)).join('\n');
  const want = rows.filter(row => (row.extra as any)?.hidden !== true).map(row => (row.is_user ? row.content : strip(row.content, [])).trim()).filter(Boolean);
  let at = 0;
  for (const [index, text] of want.entries()) {
    const found = sent.indexOf(text, at);
    if (found < 0) return `message ${index} of ${want.length} (${text.length} characters) is not there, or not in its place`;
    at = found + text.length;
  }
  const count = (text: string) => (text.match(/She does thing \d+|(?:Only said|I say|Peace) \d+/g) ?? []).length, extra = count(sent) - count(want.join('\n'));
  return extra ? `${extra} messages too many` : '';
}

/** Every saved text of the lab's owner, straight from the disk. */
export function saves(userId: string): { key: string; value: string; rev: number }[] {
  const root = join(DATA, 'users', userId, 'extensions', 'radiance_within'), found: { key: string; value: string; rev: number }[] = [];
  const walk = (folder: string) => { let names: string[] = []; try { names = readdirSync(folder); } catch { return; } for (const name of names) { const path = join(folder, name); if (statSync(path).isDirectory()) walk(path); else if (name.endsWith('.json')) try { const data = JSON.parse(readFileSync(path, 'utf8')); if (data.v === 1) found.push(data); } catch { /* being written */ } } };
  walk(root);
  return found;
}
export interface Oracle { type?: string; target?: string; unseen?: string | null; context?: Partial<ChatContext>; messages?: Message[]; now?: number }
/** The instruction the original would write for a reply to these messages. unseen: the player's message sent just now. */
export async function expected(lab: Lab, page: Page, chatId: string, { type = 'normal', target, unseen = null, context: other = {}, messages }: Oracle = {}): Promise<string> {
  const rows = (messages ?? await lab.messages(chatId)) as unknown as LumiMessage[];
  const context = { ...structuredClone(page.client.core!.snapshot.context), ...other, chatId };
  const at = target ? rows.findIndex(row => row.id === target) : -1;
  let shown = type === 'normal' ? (at >= 0 ? rows.slice(0, at) : rows) : at >= 0 && type !== 'continue' ? rows.slice(0, at + 1) : rows;
  if (type === 'normal' && shown.length && isStaged(shown.at(-1)!)) shown = shown.slice(0, -1);
  const chat = shown.map(row => toStMessage({ ...row, hidden: (row as any).extra?.hidden === true }));
  const all = saves(lab.userId), settings = all.find(item => item.key === 'radiance-within:port-settings');
  const core = createCore({ store: createStore(all.filter(item => item !== settings)), chat, context: () => context, settings: () => settings ? JSON.parse(settings.value) : {}, saveSettings() {}, innerChatter: () => meguminCleanup((holo as any).npc_inner_chatter ?? '').trim() });
  const last = chat.at(-1), hidden = type === 'normal' && last?.is_user && last.lumiId === unseen ? last : null;
  if (hidden) chat.length--;
  await core.compat.emit('GENERATION_STARTED', type, {}, false);
  if (hidden) chat.push(hidden);
  const replaced = (type === 'swipe' || type === 'regenerate') && chat.at(-1)?.lumiId === target;
  const text = (await storyInstructions(core.compat, chat.length - (replaced ? 1 : 0))).join('\n');
  core.dispose();
  return text;
}
export function firstDifference(a: string, b: string): string {
  if (a === b) return '';
  const left = a.split('\n'), right = b.split('\n'), at = left.findIndex((line, index) => line !== right[index]);
  return `line ${at < 0 ? left.length : at}: ${JSON.stringify(left[at]?.slice(0, 140))} | ${JSON.stringify(right[at < 0 ? left.length : at]?.slice(0, 140))} (${left.length} / ${right.length} lines)`;
}
/** Changes the values of the chat's workspace as its page does. */
export function change(page: Page, edit: (values: Record<string, any>) => void): void {
  const core = page.client.core!, scope = core.workspaceScope()!, state = JSON.parse(core.storage.getItem(scope)!);
  edit(state.values);
  core.storage.setItem(scope, JSON.stringify(state));
}
