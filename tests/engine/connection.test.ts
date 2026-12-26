// What a page asks of the backend and when: the whole chat only when it may have lost its view or needs another one,
// otherwise only whether what the chat runs with is another one.
import { afterAll, describe, expect, test } from 'bun:test';
import { createClient } from '../../src/frontend/client';
import { chat, saved, story } from '../inchat/story';
import { Table } from './harness';

const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
const count = (list: any[], type: string) => list.filter(message => message.type === type).length;

/** One page over the real client, which hears Lumiverse 1.3.0's events in the order its source sends them; the test is the backend. */
function open(first = 'chat-1') {
  let back: (message: any) => void = () => {}, active: any = { chatId: first, characterId: 'c', avatarImageId: null }, seq = 0;
  const events = new Map<string, (payload: any) => void>(), said: any[] = [], states = new Map<string, (value: any) => void>();
  const ctx: any = {
    host: { extensionInstallationId: 'ours' }, getActiveChat: () => active,
    sendToBackend: (message: any) => { said.push(message); }, onBackendMessage: (handler: any) => { back = handler; return () => {}; },
    events: { on: (name: string, handler: any) => { events.set(name, handler); return () => {}; } },
    state: { get: () => active, subscribe: (id: string, handler: any) => { states.set(id, handler); return () => {}; } },
  };
  const client = createClient(ctx);
  const hellos = () => said.filter(message => message.type === 'rw:hello');
  return {
    client, said, hellos,
    /** The backend answers a question, the last one by default. */
    answer(question = hellos().at(-1), settings = {}, chatId = question.chatId) {
      back({ type: 'rw:snapshot', ask: question.ask, snapshot: { protocol: 1, version: 't', seq: ++seq, context: { ...chat, chatId }, messages: story(), store: saved(), settings, generating: false } });
    },
    tell: (event: string, payload: any) => events.get(event)?.(payload),
    /** state-selectors.ts: 'chat.active' is told again whenever one of its three fields changes. */
    active(chatId: string | null, characterId: string | null) { active = { chatId, characterId, avatarImageId: null }; states.get('chat.active')?.(active); },
  };
}
/** What the listeners are told, each with the chat they can see then. */
function heard(page: ReturnType<typeof open>): string[] {
  const told: string[] = [];
  page.client.onChange(what => told.push(`${what} ${page.client.core?.snapshot.context.chatId ?? 'none'}`));
  return told;
}

describe('another chat', () => {
  test('the old chat is gone the moment another one is open', async () => {
    const page = open(); page.answer(); await wait(60);
    const told = heard(page);
    page.active('chat-2', null);
    const at = page.client.core?.workspaceScope() ?? null, first = [...told];
    await wait(60); page.answer(); page.client.dispose();
    expect(at).toBeNull();
    expect(first).toEqual(['chat none']);
    expect(told).toEqual(['chat none', 'chat chat-2']);
  });

  test('a chat switch asks once', async () => {
    const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
    page.active('chat-2', null); await wait(80);                       // ChatView.tsx:694
    page.tell('SETTINGS_UPDATED', { key: 'activeChatId', value: 'chat-2' }); page.tell('CHAT_SWITCHED', { chatId: 'chat-2' }); await wait(80); // settings.service.ts, putSettingAsync
    page.active('chat-2', 'c'); await wait(80);                        // ChatView.tsx:761
    const asked = page.hellos().slice(before).map(message => message.chatId); page.client.dispose();
    expect(asked).toEqual(['chat-2']);
  });

  test('a switch on another device asks nothing here', async () => {
    const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
    page.tell('SETTINGS_UPDATED', { key: 'activeChatId', value: 'chat-9' }); page.tell('CHAT_SWITCHED', { chatId: 'chat-9' }); await wait(80);
    const asked = page.hellos().length - before; page.client.dispose();
    expect(asked).toBe(0);
  });

  test('there and back at once ends with the first chat, and a late answer about the other one says nothing', async () => {
    const page = open(); page.answer(); await wait(60);
    const told = heard(page);
    page.active('chat-2', null); page.active('chat-1', 'c'); await wait(80);
    page.answer(); expect(page.client.core?.snapshot.context.chatId).toBe('chat-1');
    page.active('chat-2', null); await wait(80); const late = page.hellos().at(-1);
    page.active('chat-3', null); await wait(80); told.length = 0;
    page.answer(late); const meanwhile = [page.client.core, [...told]];
    page.answer(); page.client.dispose();
    expect(meanwhile).toEqual([null, []]);
    expect(told).toEqual(['chat chat-3']);
  });

  test('a chat that cannot be read is asked for once', async () => {
    const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
    page.active('chat-2', null); await wait(80);
    page.answer(page.hellos().at(-1), {}, null); await wait(2500);
    const asked = page.hellos().length - before, shown = page.client.core?.snapshot.context.chatId; page.client.dispose();
    expect([asked, shown]).toEqual([1, null]);
  });
});

describe('the connection', () => {
  test('a reconnect asks once, after the sign-in', async () => {
    const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
    page.tell('CONNECTED', {}); await wait(80); const early = page.hellos().length - before;
    page.tell('CONNECTED', { userId: 'u', role: 'user', extensionCommands: [] }); await wait(80);
    const all = page.hellos().length - before; page.client.dispose();
    expect([early, all]).toEqual([0, 1]);
  });

  test('a restarted extension is asked again, another one is not', async () => {
    const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
    page.tell('SPINDLE_EXTENSION_LOADED', { extensionId: 'another', identifier: 'x', name: 'X' }); await wait(80); const other = page.hellos().length - before;
    page.tell('SPINDLE_EXTENSION_LOADED', { extensionId: 'ours', identifier: 'radiance_within', name: 'Radiance Within' }); await wait(80);
    const ours = page.hellos().length - before; page.client.dispose();
    expect([other, ours]).toEqual([0, 1]);
  });
});

describe('what a chat runs with', () => {
  // A binding or another connection changes which preset the chat uses. The setting stands in for the binding.
  for (const [name, event, payload] of [
    ['a binding', 'PRESET_PROFILE_CHANGED', { key: 'presetProfile:chat:x', binding: { preset_id: 'none' } }],
    ['the connection', 'SETTINGS_UPDATED', { key: 'activeProfileId', value: 'c2' }],
  ] as const) test(`${name} reaches both pages, without the whole chat`, async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), views = [await table.view(chat), await table.view(chat)];
    expect(views[0]!.core.snapshot.context.presetActive).toBe(true);
    const came = () => views.map(view => [count(view.page.seen, 'rw:snapshot'), count(view.page.seen, 'rw:context')]), before = came();
    host.settings.set('u1 activeLoomPresetId', null); (host as any).emit(event, payload, 'u1');
    await wait(500); await host.settle();
    const now = views.map(view => view.core.snapshot.context.presetActive), after = came();
    for (const view of views) view.dispose();
    expect(now).toEqual([false, false]);
    expect(after).toEqual(before.map(([snapshots, contexts]) => [snapshots!, contexts! + 1]));
  });

  test('the variables of a preset change nothing', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat), before = view.page.said.length;
    (host as any).emit('PRESET_PROFILE_CHANGED', { key: 'presetProfileVariables:x', promptVariables: {} }, 'u1');
    await wait(400); await host.settle();
    const said = view.page.said.length - before; view.dispose();
    expect(said).toBe(0);
  });

  const other = (table: Table) => table.host.personas.set('other', { ...[...table.host.personas.values()].find((item: any) => item.user === 'u1'), id: 'other', name: 'Other', is_default: false });

  test('a changed persona brings one snapshot', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
    other(table);
    const before = count(view.page.seen, 'rw:snapshot');
    host.set('u1', 'activePersonaId', 'other'); await wait(500); await host.settle();
    expect(view.core.snapshot.context.personaId).toBe('other');
    const came = count(view.page.seen, 'rw:snapshot') - before; view.dispose();
    expect(came).toBe(1);
  });

  test('a persona saved while a chat is being read is the one the page ends with', async () => {
    for (const hops of [0, 2, 5, 9, 14, 22, 35]) {
      const table = new Table(), { host } = table, first = host.newChat(), second = host.newChat(), view = await table.view(first);
      other(table);
      view.page.open(second);
      // The page asks 40 ms after the move; from then on the chat is read, step by step.
      await wait(41);
      for (let i = 0; i < hops; i++) await new Promise(done => setImmediate(done));
      host.set('u1', 'activePersonaId', 'other');
      await wait(450); await host.settle();
      const context = view.core.snapshot.context; view.dispose();
      expect([context.chatId, context.personaId], `after ${hops} steps`).toEqual([second, 'other']);
    }
  }, 20_000);

  test('news on the way from the home page into a chat does not take the question away', async () => {
    const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(null);
    const hellos = () => view.page.said.filter((message: any) => message.type === 'rw:hello' && message.chatId === chat).length;
    view.page.open(chat);
    for (let i = 0; i < 200 && !hellos(); i++) await wait(1);
    (host as any).emit('PERSONA_CHANGED', { id: 'persona-u1' }, 'u1');
    await wait(400); await host.settle();
    expect(view.core.snapshot.context.chatId).toBe(chat);
    const asked = hellos(); view.dispose();
    expect(asked).toBe(1);
  });
});

// The brightness of the page, on a stand-in document: just enough for lightPage() and the watch on the theme.
describe('the theme', () => {
  const names = ['document', 'getComputedStyle', 'MutationObserver'] as const, before = names.map(name => (globalThis as any)[name]);
  afterAll(() => names.forEach((name, index) => { (globalThis as any)[name] = before[index]; }));
  test('changed from dark to light it is told once', async () => {
    let color = 'rgb(10, 10, 10)';
    const watching: (() => void)[] = [], body = { parentElement: null };
    Object.assign(globalThis, {
      document: { body, documentElement: {}, querySelector: () => null }, getComputedStyle: () => ({ backgroundColor: color }),
      MutationObserver: class { constructor(private run: () => void) {} observe() { watching.push(this.run); } disconnect() {} },
    });
    const page = open(); page.answer();
    const patches = () => page.said.filter(message => message.type === 'rw:settings-patch').map(message => message.patch);
    color = 'rgb(250, 250, 250)'; for (const run of watching) { run(); run(); }   // useThemeApplicator.ts: the mode, then the colors over 280 ms
    await wait(600); page.client.dispose();
    expect(patches()).toEqual([{ lightPage: true }]);
  });
});
