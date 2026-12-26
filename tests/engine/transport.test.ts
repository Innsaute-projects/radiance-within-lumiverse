// Long messages, slow lines, and saves that fail.
import { describe, expect, test } from 'bun:test';
import { MAX_VALUE, TOO_LARGE, type BackendMessage, type FrontendMessage, type PartMessage } from '../../src/shared/contract';
import { PART, PartReceiver, PartSender } from '../../src/shared/parts';
import { createViewCore } from '../../src/core/view-core';
import { createBridge } from '../../src/workspace/bridge';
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
    view.page.ctx.sendToBackend({ type: 'rw:store-set', clientId: 'x', id: '1', key: scope, value: 'x'.repeat(MAX_VALUE + 1), baseRev: 0 }); await host.settle();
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
    await host.settle();
    // The page shows it already; the backend has not heard of it.
    expect(coins(view)).toEqual(['royal coin']); expect(coins(await table.view(chat))).not.toEqual(['royal coin']);
    view.page.reconnect(); await host.settle(100);
    expect(coins(view)).toEqual(['royal coin']); expect(coins(await table.view(chat))).toEqual(['royal coin']);
  });
});

type View = Awaited<ReturnType<Table['view']>>;
const maxTruths = (view: View) => view.core.values()!['notebook.maxTruths'];
/** The text of the open chat's workspace with one value changed, as a page would save it. */
function withTruths(core: { storage: { getItem(key: string): string | null }; workspaceScope(): string | null }, truths: number): [string, string] {
  const scope = core.workspaceScope()!, state = JSON.parse(core.storage.getItem(scope)!);
  state.values['notebook.maxTruths'] = truths;
  return [scope, JSON.stringify(state)];
}
/** A core of the workspace frame, over a copy of the page's as ws:init gives it; its writes go where the window sends them. */
const frameOf = (view: View, send = (message: FrontendMessage) => view.client.send(structuredClone(message))) =>
  createViewCore(structuredClone(view.core.snapshot), { clientId: view.client.clientId, send });
const reconnect = async (table: Table, view: View) => { view.page.reconnect(); await table.host.settle(120); };

describe('writes that are not confirmed yet', () => {
  /** A workspace window as workspace-window.ts and boot.ts wire it, without the page in it. */
  function openWindow(view: View) {
    const core = frameOf(view);
    const workspace = createBridge(core, { call: async () => [] as any, close() {}, chatPage: () => ({ room: 'none', dialogue: [] }), storyUpdated() {}, statusChanged() {} });
    const stop = view.client.onBackendMessage(message => { workspace.receive(structuredClone(message)); });
    const state = workspace.bridge.load();
    return { state, close: stop, save(truths: number) { state.values['notebook.maxTruths'] = truths; workspace.bridge.save(state); } };
  }

  test('a workspace opened again before its save is confirmed shows it, and can go on', async () => {
    const table = new Table(), chat = table.host.newChat(), view = await table.view(chat);
    const one = openWindow(view);
    one.save(5);
    one.close();
    // Nothing has been answered yet.
    const two = openWindow(view), shown = two.state.values['notebook.maxTruths'];
    await table.host.settle(60);
    let refused = '';
    try { two.save(1); } catch (error) { refused = (error as Error).message; }
    await table.host.settle(60);
    const stored = maxTruths(view), left = view.client.waiting();
    two.close(); view.dispose();
    expect({ shown, refused, stored, left }).toEqual({ shown: 5, refused: '', stored: 1, left: false });
  });

  test('sharing switched on while the line is down is on after the reconnect, and what was changed under it is everyone\'s', async () => {
    const table = new Table(), first = table.host.newChat(), second = table.host.newChat(), view = await table.view(first);
    await change(view.client, table.host, values => { values['notebook.maxTruths'] = 3; });
    view.page.lose();
    expect(view.core.setSharing(true, view.core.workspaceScope()!)).toBe(true);
    await change(view.client, table.host, values => { values['notebook.maxTruths'] = 5; });
    await reconnect(table, view);
    const other = await table.view(second);
    const result = { page: view.core.sharing(), backend: other.core.sharing(), here: maxTruths(view), there: maxTruths(other), left: view.client.waiting() };
    other.dispose(); view.dispose();
    expect(result).toEqual({ page: true, backend: true, here: 5, there: 5, left: false });
  });

  test('sharing switched on and off again while the line is down stays off, and the change under it stays', async () => {
    const table = new Table(), first = table.host.newChat(), second = table.host.newChat(), view = await table.view(first);
    view.page.lose();
    view.core.setSharing(true, view.core.workspaceScope()!);
    await change(view.client, table.host, values => { values['notebook.maxTruths'] = 7; });
    view.core.setSharing(false, view.core.workspaceScope()!);
    await reconnect(table, view);
    const other = await table.view(second), again = await table.view(first);
    const result = { page: view.core.sharing(), backend: other.core.sharing(), here: maxTruths(again), left: view.client.waiting() };
    again.dispose(); other.dispose(); view.dispose();
    expect(result).toEqual({ page: false, backend: false, here: 7, left: false });
  });

  test('"Open in the Background" switched on while the line is down is on after the reconnect', async () => {
    const table = new Table(), chat = table.host.newChat(), view = await table.view(chat);
    view.page.lose();
    view.core.setDock({ on: true });
    await reconnect(table, view);
    const other = await table.view(chat), result = [view.core.dock().on, other.core.dock().on];
    other.dispose(); view.dispose();
    expect(result).toEqual([true, true]);
  });

  test('a setting changed before a restarted backend knows the page is answered to it', async () => {
    const table = new Table(), chat = table.host.newChat(), view = await table.view(chat);
    await table.restart();
    view.core.setDock({ on: true });
    await table.host.settle(120);
    const told = view.page.seen.filter((message: any) => message.type === 'rw:settings' && message.seq === 0).length;
    const result = [told, view.core.dock().on, view.client.waiting()];
    view.dispose();
    expect(result).toEqual([1, true, false]);
  });

  test('a frame that has not heard of another device\'s save does not overwrite it', async () => {
    const table = new Table(), chat = table.host.newChat(), a = await table.view(chat), b = await table.view(chat), sent: FrontendMessage[] = [];
    const frame = frameOf(a, message => sent.push(message));
    await change(b.client, table.host, values => { values['notebook.maxTruths'] = 4; });
    expect(maxTruths(a)).toBe(4);
    frame.storage.setItem(...withTruths(frame, 9));
    for (const message of sent) a.client.send(message);
    await table.host.settle(120);
    const result = [maxTruths(a), maxTruths(b), a.client.waiting()];
    frame.dispose(); a.dispose(); b.dispose();
    expect(result).toEqual([4, 4, false]);
  });

  /** Device A has lost its line, B saves first, A saves and reconnects: what A's page is told about the refusal. */
  async function overtaken(save: (view: View) => void) {
    const table = new Table(), chat = table.host.newChat(), a = await table.view(chat), b = await table.view(chat), refused: string[] = [], heard: string[] = [];
    a.client.onRefused(key => refused.push(key));
    a.client.onBackendMessage(message => heard.push(message.type));
    a.page.lose();
    await change(b.client, table.host, values => { values['notebook.maxTruths'] = 4; });
    const scope = a.core.workspaceScope()!;
    save(a);
    await reconnect(table, a);
    a.dispose(); b.dispose();
    expect(heard).toContain('rw:store-conflict');
    return { refused, scope };
  }
  test('a save refused after the window closed is said by the page', async () => {
    const { refused, scope } = await overtaken(view => {
      const frame = frameOf(view);
      frame.storage.setItem(...withTruths(frame, 5));
      frame.dispose(); // the window closes
    });
    expect(refused).toContain(scope);
  });
  test('a refused write of the page\'s own is told to nobody', async () => {
    expect((await overtaken(view => view.core.storage.setItem(...withTruths(view.core, 5)))).refused).toEqual([]);
  });
});

describe('the workspace\'s questions', () => {
  const hellos = (view: View) => view.page.said.filter((message: any) => message.type === 'rw:hello') as any[];

  test('after a gap it is the page\'s own', async () => {
    const table = new Table(), chat = table.host.newChat(), view = await table.view(chat), before = hellos(view).length;
    view.client.send({ type: 'rw:hello', clientId: view.client.clientId, chatId: chat });
    await table.host.settle(60);
    const asked = hellos(view).slice(before);
    view.dispose();
    expect(asked.map(message => [message.chatId, typeof message.ask, message.opening])).toEqual([[chat, 'string', undefined]]);
  });

  test('its opening one and the page\'s own wait beside each other behind a long save', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), before = hellos(view).length;
    const held: any[] = [], release = view.page.hold(payload => held.push(payload));
    const scope = view.core.workspaceScope()!, state = JSON.parse(view.core.storage.getItem(scope)!);
    state.values['world.notes'] = 'x'.repeat(PART * 6);
    view.core.storage.setItem(scope, JSON.stringify(state));
    view.client.send({ type: 'rw:hello', clientId: view.client.clientId, chatId: chat, ask: 'open', opening: true });
    view.page.reconnect();
    await host.settle(80);
    release(); for (const message of held) view.page.deliver(message);
    await host.settle(200);
    const asked = hellos(view).slice(before).map(message => message.opening === true ? 'opening' : 'own');
    view.dispose();
    expect(asked).toEqual(['opening', 'own']);
  });
});

describe('of two choices of a setting the newer one counts', () => {
  const size = (view: View) => view.core.dock().size;
  /** Two pages of one chat, the first one with its line lost. */
  async function apart() {
    const table = new Table(), chat = table.host.newChat(), a = await table.view(chat), b = await table.view(chat);
    a.page.lose();
    return { table, chat, a, b, async back() { await table.host.settle(); await reconnect(table, a); await table.host.settle(200); } };
  }

  for (const later of ['A', 'B'] as const) for (const restarted of [false, true]) test(`by when it was made: ${later}'s is the later one${restarted ? ', with a restart in between' : ''}`, async () => {
    const { table, chat, a, b, back } = await apart();
    const choose = {
      // The second setting is one that only A changes.
      A: () => { a.core.setDock({ size: 120 }); a.client.send({ type: 'rw:settings-patch', clientId: a.client.clientId, id: 'own', patch: { lightPage: true } }); },
      B: () => { b.core.setDock({ size: 80 }); },
    };
    choose[later === 'A' ? 'B' : 'A']();
    await pause(20);
    choose[later]();
    if (restarted) await table.restart();
    await back();
    const c = await table.view(chat), wanted = later === 'A' ? 120 : 80;
    const result = { sizes: [a, b, c].map(size), light: [a, c].map(view => view.core.snapshot.settings.lightPage), left: [a.client.waiting(), b.client.waiting()] };
    a.dispose(); b.dispose(); c.dispose();
    expect(result).toEqual({ sizes: [wanted, wanted, wanted], light: [true, true], left: [false, false] });
  });

  test('on, off and on again with slow answers never shows off in between', async () => {
    const table = new Table(), chat = table.host.newChat(), view = await table.view(chat), held: any[] = [], release = view.page.hold(payload => held.push(payload));
    for (const on of [true, false, true]) { view.core.setDock({ on }); await table.host.settle(); }
    release();
    const seen = [view.core.dock().on];
    for (const message of held) { view.page.deliver(message); seen.push(view.core.dock().on); }
    const answers = held.filter(message => message.type === 'rw:settings').length, left = view.client.waiting();
    view.dispose();
    expect({ answers, seen: [...new Set(seen)], left }).toEqual({ answers: 3, seen: [true], left: false });
  });

  test('a page\'s own newer choice is not lost to the long way its older one took', async () => {
    const table = new Table(), chat = table.host.newChat(), view = await table.view(chat), send = view.page.ctx.sendToBackend, kept: any[] = [];
    view.page.ctx.sendToBackend = (message: any) => { kept.push(message); };
    view.core.setDock({ size: 120 });
    await pause(10);
    view.core.setDock({ size: 80 }); // lost with the line
    await pause(100);
    view.page.ctx.sendToBackend = send;
    send(kept[0]); // the first one arrives at last
    await table.host.settle();
    view.page.lose();
    await table.host.settle();
    await reconnect(table, view);
    const other = await table.view(chat), result = [size(view), size(other), view.client.waiting()];
    view.dispose(); other.dispose();
    expect(result).toEqual([80, 80, false]);
  });

  test('a clock that was put back does not hold up later choices', async () => {
    const table = new Table(), chat = table.host.newChat(), a = await table.view(chat), b = await table.view(chat), clock = Date.now;
    try {
      Date.now = () => clock() + 3_600_000;
      a.core.setDock({ size: 120 }); await table.host.settle();
    } finally { Date.now = clock; }
    // Also one that waited a moment on its way out.
    const send = b.page.ctx.sendToBackend;
    b.page.ctx.sendToBackend = (message: any) => send(message.type === 'rw:settings-patch' ? { ...message, ages: Object.fromEntries(Object.keys(message.patch).map(key => [key, 5])) } : message);
    b.core.setDock({ size: 80 }); await table.host.settle();
    const result = [size(a), size(b)];
    a.dispose(); b.dispose();
    expect(result).toEqual([80, 80]);
  });

  test('a choice of the frame that came too late ends in the frame too, when the page has said it again', async () => {
    const { a, b, back } = await apart(), frame = frameOf(a);
    a.client.onBackendMessage(message => { frame.apply(structuredClone(message)); });
    frame.setDock({ size: 120 });
    await pause(20);
    b.core.setDock({ size: 80 });
    await back();
    const result = [size(a), frame.dock().size, a.client.waiting(), frame.waiting()];
    frame.dispose(); a.dispose(); b.dispose();
    expect(result).toEqual([80, 80, false, false]);
  });

  test('one that waited behind a long save keeps its age', async () => {
    const { a, b, back } = await apart(), scope = a.core.workspaceScope()!, state = JSON.parse(a.core.storage.getItem(scope)!);
    state.values['world.notes'] = 'x'.repeat(PART * 6);
    a.core.storage.setItem(scope, JSON.stringify(state));
    a.core.setDock({ size: 120 });
    await pause(20);
    b.core.setDock({ size: 80 });
    await back();
    const result = [size(a), size(b)];
    a.dispose(); b.dispose();
    expect(result).toEqual([80, 80]);
  });

  test('sharing switched on while offline does not undo a later switch off, and the pages agree with the backend', async () => {
    const { table, chat, a, b, back } = await apart();
    a.core.setSharing(true, a.core.workspaceScope()!);
    await pause(20);
    b.core.setSharing(true, b.core.workspaceScope()!);
    await table.host.settle();
    b.core.setSharing(false, b.core.workspaceScope()!);
    await back();
    const c = await table.view(chat);
    const result = { sharing: [a, b, c].map(view => view.core.sharing()), truths: maxTruths(a) === maxTruths(c), left: a.client.waiting() };
    a.dispose(); b.dispose(); c.dispose();
    expect(result).toEqual({ sharing: [false, false, false], truths: true, left: false });
  });
});
