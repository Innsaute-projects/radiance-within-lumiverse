// Which message a reply is being written into, as the backend tells every page: at its start, to a page that comes
// later, and when it only learns it on the way.
import { describe, expect, test } from 'bun:test';
import { Table, hidden } from './harness';

const bonds = (text: string) => hidden(['Bonds_Update', text]);
const FIRST = `A.${bonds('Mira.Known: Affection 38, Trust 52 (old friends)')}`;
type View = Awaited<ReturnType<Table['view']>>;
/** What the page goes by. */
const now = ({ core: { snapshot } }: View) => ({ generating: snapshot.generating, running: snapshot.running });
const QUIET = { generating: false, running: undefined };

describe('the message being written', () => {
  test('a new reply: its own id, which the page has no message for until it has text', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', FIRST);
    const finished = host.last(chat).id;
    let late: View, again: View;
    host.say(chat, 'Two.');
    await host.generate(chat, 'normal', { text: 'B.', meanwhile: async () => {
      const staged = host.last(chat).id, running = { type: 'normal', writing: staged };
      await host.settle();
      expect(staged).not.toBe(finished);
      expect(now(view)).toEqual({ generating: true, running });
      expect(view.core.getContext().chat.some((message: any) => message.lumiId === staged)).toBe(false);
      // The page is loaded again, and the chat is opened a second time.
      again = await table.view(chat); late = await table.view(chat);
      for (const page of [again, late]) expect(now(page)).toEqual({ generating: true, running });
      again.dispose();
    } });
    await host.settle();
    for (const page of [view, late!]) { expect(now(page)).toEqual(QUIET); expect(page.core.getContext().chat.at(-1).mes).toBe('B.'); }
    expect(table.errors()).toEqual([]);
  });

  test('sent with nothing written: the reply before it is not the one being written', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', FIRST);
    const finished = host.last(chat).id;
    await host.generate(chat, 'normal', { text: 'B.', meanwhile: async () => {
      await host.settle();
      expect(view.core.getContext().chat.at(-1).lumiId).toBe(finished);
      expect(view.core.snapshot.running!.writing).not.toBe(finished);
    } });
  });

  test('written anew, gone on with, in the background, and for the player', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    await table.play(chat, 'One.', FIRST);
    const last = host.last(chat).id, seen: unknown[] = [];
    const run = async (type: string, options = {}) => { await host.generate(chat, type, { text: 'C.', ...options, meanwhile: async () => { await host.settle(); seen.push(view.core.snapshot.running); } }); await host.settle(); };
    await run('swipe'); await run('regenerate'); await run('continue'); await run('swipe', { background: true }); await run('impersonate');
    expect(seen).toEqual([
      { type: 'swipe', writing: last }, { type: 'regenerate', writing: last },
      // Lumiverse does not name the one it goes on with.
      { type: 'continue', writing: last },
      // The version the player reads stays as it is.
      { type: 'swipe', writing: null }, { type: 'impersonate', writing: null },
    ]);
    expect(now(view)).toEqual(QUIET);
  });

  test('one reply right after the other, with no word of an end between them', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), heard: unknown[] = [];
    await table.play(chat, 'One.', FIRST);
    view.client.onChange(what => { if (what === 'generating') heard.push(view.core.snapshot.running?.writing ?? null); });
    const member = (n: number) => ({ generationId: `member-${n}`, chatId: chat, generationType: 'normal' });
    const one = host.create(chat, { is_user: false, name: 'Mira', content: '' });
    host.emit('GENERATION_STARTED', { ...member(1), targetMessageId: one.id }, 'u1'); await host.settle();
    host.edit(one.id, 'First.');
    const two = host.create(chat, { is_user: false, name: 'Tomas', content: '' });
    host.emit('GENERATION_STARTED', { ...member(2), targetMessageId: two.id }, 'u1');
    host.emit('GENERATION_ENDED', { ...member(1), messageId: one.id }, 'u1'); await host.settle();
    expect(now(view)).toEqual({ generating: true, running: { type: 'normal', writing: two.id } });
    expect(view.core.getContext().chat.at(-1).mes).toBe('First.');
    host.edit(two.id, 'Second.');
    host.emit('GENERATION_ENDED', { ...member(2), messageId: two.id }, 'u1'); await host.settle();
    expect(now(view)).toEqual(QUIET);
    expect(heard).toEqual([one.id, two.id, null]);
  });

  test('a reply that goes on, before the backend has read the chat it stands in', async () => {
    const table = new Table(), { host } = table, chat = host.newChat();
    await table.play(chat, 'One.', FIRST);
    await table.restart();
    const last = host.last(chat).id;
    host.emit('GENERATION_STARTED', { generationId: 'late', chatId: chat, generationType: 'continue' }, 'u1'); await host.settle();
    const view = await table.view(chat);
    expect(now(view)).toEqual({ generating: true, running: { type: 'continue', writing: last } });
    // Another message is the last one after all.
    const next = host.create(chat, { is_user: false, name: 'Mira', content: 'And then?' }); await host.settle(400);
    expect(view.core.snapshot.running).toEqual({ type: 'continue', writing: next.id });
    // What is posted while it is written is not what it goes on with.
    host.clock = Date.now() / 1000 + 60;
    host.create(chat, { is_user: false, name: 'ImageGen', content: 'A picture.' }); await host.settle(400);
    expect(view.core.snapshot.running).toEqual({ type: 'continue', writing: next.id });
  });
});
