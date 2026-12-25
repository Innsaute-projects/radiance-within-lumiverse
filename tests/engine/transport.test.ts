// Long messages, slow lines, and saves that fail.
import { describe, expect, test } from 'bun:test';
import { MAX_VALUE, TOO_LARGE, type BackendMessage, type FrontendMessage, type PartMessage } from '../../src/shared/contract';
import { PART, PartReceiver, PartSender } from '../../src/shared/parts';
import { Table, change, world } from './harness';

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
const count = (list: { type: string }[], type: string) => list.filter(message => message.type === type).length;
const coins = (view: { core: any }) => view.core.values()?.['world.currencies'];
/** A chat whose messages alone are about a megabyte. */
function longChat(table: Table, size = 1_000_000): string {
  const chat = table.host.newChat(), prose = 'Mira looks at the rain. „Du bist spät“, she says. 夜が来た。 '.repeat(200);
  for (let length = 0; length < size; length += prose.length) { table.host.say(chat, 'I nod.'); table.host.create(chat, { is_user: false, name: 'Mira', content: prose }); }
  return chat;
}

describe('parts', () => {
  const link = () => {
    const sent: any[] = [], got: any[] = [];
    const receiver = new PartReceiver<any>(answer => { answers.push(answer); }), answers: any[] = [];
    const sender = new PartSender<any>(message => sent.push(message), 's');
    const carry = () => { for (const message of sent.splice(0)) { if (message.type === 'rw:part') { const whole = receiver.take(message); if (whole) got.push(whole); } else got.push(message); } for (const answer of answers.splice(0)) sender.answer(answer); };
    return { sent, got, answers, sender, receiver, carry };
  };

  test('a long message arrives as it was, in order, with little on the way at a time', () => {
    const { sent, got, sender, carry } = link(), long = { type: 'x', text: '夜😀\n"\\'.repeat(200_000) };
    sender.send({ type: 'a' }); sender.send(long); sender.send({ type: 'b' });
    let most = 0;
    for (let i = 0; i < 100 && got.length < 3; i++) { most = Math.max(most, sent.filter(message => message.type === 'rw:part').reduce((sum, message) => sum + bytes(message), 0)); carry(); }
    expect(got).toEqual([{ type: 'a' }, long, { type: 'b' }]);
    expect(most).toBeLessThan(2 * 1024 * 1024);
  });
  test('one part is far below what the host takes, whatever it holds', () => {
    for (const letter of ['a', '夜', '"', '\\', '\u0001', '😀', '\ud800']) {
      const { sent, sender } = link(); sender.send({ type: 'x', text: letter.repeat(PART) });
      for (const part of sent as PartMessage[]) expect(bytes({ type: 'SPINDLE_BACKEND_MSG', payload: part }), letter).toBeLessThan(1024 * 1024);
    }
  });
  test('a newer one takes the place of one on its way, and a receiver that forgot gets it all again', () => {
    const { sent, got, answers, sender, receiver, carry } = link(), long = (name: string) => ({ type: 'x', name, text: 'y'.repeat(PART * 6) });
    sender.send(long('old')); sender.send(long('new'), { replaces: older => older.type === 'x', evenNow: true });
    for (let i = 0; i < 10; i++) carry();
    expect(got.map(message => message.name)).toEqual(['new']);
    sender.send(long('again')); carry();
    // The other side starts anew in the middle of it.
    receiver.take({ type: 'rw:part', id: 'other', index: 0, count: 2, text: '' }); answers.length = 0;
    for (let i = 0; i < 10; i++) carry();
    expect(got.map(message => message.name)).toEqual(['new', 'again']);
    expect(sent).toEqual([]);
  });
});

describe('a long chat on a slow line', () => {
  test('one snapshot comes in parts, and asking again brings no second one', async () => {
    const table = new Table(), { host } = table, chat = longChat(table), page = host.page('u1', chat), { createClient } = await import('../../src/frontend/client');
    // Nothing gets through to the page for a while: more hellos are said than there are answers.
    const held: any[] = [], receive = page.hold(payload => { held.push(payload); });
    const client = createClient(page.ctx), relayed: BackendMessage[] = []; client.onBackendMessage(message => relayed.push(message));
    await pause(6500); await host.settle();
    const hellos = page.said.filter((message: FrontendMessage) => message.type === 'rw:hello') as any[];
    expect(hellos.length).toBeGreaterThan(1); expect(new Set(hellos.map(message => message.ask)).size).toBe(1);
    expect(held.filter(message => message.type === 'rw:hello-ok').length).toBe(hellos.length);
    expect(held.reduce((sum, message) => sum + bytes(message), 0)).toBeLessThan(2 * 1024 * 1024);
    receive(); for (const message of held) page.deliver(message);
    await host.settle(50);
    expect(client.core!.snapshot.messages).toHaveLength(host.messages(chat).length);
    // The frame hears of one whole snapshot and nothing of the parts.
    expect(relayed.map(message => message.type)).toEqual(['rw:snapshot']);
    for (const message of page.seen) expect(bytes(message)).toBeLessThan(1024 * 1024);
    // Once it is there nothing is asked any more.
    const before = page.said.length; await pause(2500); expect(page.said.length).toBe(before);
    client.dispose();
  }, 20_000);

  test('a connection that broke in the middle gets a fresh one, and so does another chat', async () => {
    const table = new Table(), { host } = table, one = longChat(table), two = longChat(table), page = host.page('u1', one), { createClient } = await import('../../src/frontend/client');
    const release = page.hold(() => {}), client = createClient(page.ctx); await host.settle(20);
    release(); page.reconnect(); await host.settle(80);
    expect(client.core!.snapshot.context.chatId).toBe(one);
    const other = page.hold(() => {}); page.open(two); await host.settle(80); other();
    page.open(one); await host.settle(120);
    expect(client.core!.snapshot.context.chatId).toBe(one);
    expect(client.core!.snapshot.messages).toHaveLength(host.messages(one).length);
    client.dispose();
  }, 20_000);
});

describe('saves', () => {
  test('a workspace of the size upstream allows is saved, in one try', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), scope = view.core.workspaceScope()!;
    const state = JSON.parse(view.core.storage.getItem(scope)!); state.values['world.notes'] = '';
    state.values['world.notes'] = '夜"'.repeat(Math.floor((4_000_000 - JSON.stringify(state).length) / 3));
    const text = JSON.stringify(state), before = page(view);
    expect(text.length).toBeGreaterThan(3_999_900);
    view.core.storage.setItem(scope, text); await host.settle();
    expect(JSON.parse(host.files.get([...host.files.keys()].find(name => name.includes(chat))!)!).value).toBe(text);
    expect(before()).toBe(0);
    expect(view.page.said.every((message: any) => bytes(message) < 1024 * 1024)).toBe(true);
    const saved = count(view.page.said, 'rw:part'); await pause(300);
    expect(count(view.page.said, 'rw:part')).toBe(saved);
  }, 20_000);
  const page = (view: any) => () => view.page.seen.filter((message: any) => message.type === 'rw:store-failed' || message.type === 'rw:store-conflict').length;

  test('one that is too long is refused at once, in upstream\'s words, and nothing of it is sent', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), scope = view.core.workspaceScope()!, before = view.core.storage.getItem(scope), said = view.page.said.length;
    expect(() => view.core.storage.setItem(scope, 'x'.repeat(MAX_VALUE + 1))).toThrow(TOO_LARGE);
    await host.settle();
    expect(view.core.storage.getItem(scope)).toBe(before); expect(view.page.said.length).toBe(said);
    // And by the backend, for whoever sends it all the same.
    view.client.send({ type: 'rw:store-set', clientId: 'x', id: '1', key: scope, value: 'x'.repeat(MAX_VALUE + 1), baseRev: 0 }); await host.settle();
    expect(view.page.seen.filter((message: any) => message.type === 'rw:store-failed')).toEqual([{ type: 'rw:store-failed', origin: 'x', key: scope, error: TOO_LARGE }]);
  }, 20_000);

  test('a disk that stays full: the page hears of it, nothing is given up, and it hears when all is well', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), scope = view.core.workspaceScope()!;
    const heard: BackendMessage[] = []; view.client.onBackendMessage(message => heard.push(message));
    host.fullDisk = true;
    await change(view.client, host, values => { values['world.currencies'] = ['royal coin']; });
    await pause(8000); // longer than the quick tries of old
    expect(coins(view)).toEqual(['royal coin']); expect(view.core.snapshot.unsaved).toContain(scope);
    expect(heard.filter(message => message.type === 'rw:store-failed' && message.key === scope)).toEqual([{ type: 'rw:store-failed', origin: view.client.clientId, key: scope, error: 'ENOSPC: no space left on device' }]);
    // A page that comes now is told as well.
    expect((await table.view(chat)).core.snapshot.unsaved).toContain(scope);
    host.fullDisk = false; await pause(8000); await host.settle();
    expect(heard.filter(message => message.type === 'rw:store' && message.saved && message.entries[0]!.key === scope)).toHaveLength(1);
    expect(view.core.snapshot.unsaved).toEqual([]);
    await table.restart();
    expect(coins(await table.view(chat))).toEqual(['royal coin']);
  }, 40_000);

  test('a chat deleted while its save waits for the disk stays deleted', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    host.fullDisk = true; await change(view.client, host, values => { values['world.currencies'] = ['royal coin']; });
    host.deleteChat(chat); await host.settle(); host.fullDisk = false; await pause(400); await host.settle();
    expect([...host.files.keys()].filter(name => name.includes(chat))).toEqual([]);
  });

  test('a save that got lost with the connection is sent again, also one of a frame that is gone', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat); await table.play(chat, 'One.', `A.${world('Loc: North Gate')}`);
    const scope = view.core.currentScope()!, state = JSON.parse(view.core.storage.getItem(scope)!); state.values['world.currencies'] = ['royal coin'];
    view.page.lose(); await host.settle();
    view.client.send({ type: 'rw:store-set', clientId: 'frame', id: 'frame:1', key: scope, value: JSON.stringify(state), baseRev: view.core.snapshot.store.find(entry => entry.key === scope)!.rev });
    await host.settle(); expect(coins(view)).not.toEqual(['royal coin']);
    view.page.reconnect(); await host.settle(100);
    expect(coins(view)).toEqual(['royal coin']);
  });
});
