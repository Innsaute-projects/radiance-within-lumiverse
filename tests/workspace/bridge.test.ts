// The bridge main.js works through, over a core in memory.
import { beforeEach, expect, test } from 'bun:test';
import { normalizeState } from '#up/ui/workspace-state.js';
import type { FrontendMessage, Snapshot, ViewCore } from '../../src/shared/contract';
import { createBridge, type WorkspaceBridge } from '../../src/workspace/bridge';
import { realCore } from './harness';
import { chat, messages, noChat, scope, snapshot } from './story';

const { createViewCore } = await import(realCore ? '../../src/core/view-core' : './stand-in-core') as { createViewCore: typeof import('./stand-in-core').createViewCore };

let sent: FrontendMessage[], calls: [string, ...unknown[]][], updates: number, closes: number, answers: Record<string, unknown>;
let core: ViewCore, workspace: WorkspaceBridge;
function open(change: Partial<Snapshot> = {}) {
  sent = []; calls = []; updates = closes = 0;
  answers = { releaseStatus: { state: 'complete' }, publicContextStatus: null, presetEdited: true, useRelease: { state: 'added' }, queuePublicContext: true, requestStoryUpdate: true, readActiveLore: { books: [{ id: 'b' }] } };
  core = createViewCore(snapshot(change), { clientId: 'frame', send: message => sent.push(message) });
  workspace = createBridge(core, {
    call: (async (method: string, ...args: unknown[]) => { calls.push([method, ...args]); return answers[method]; }) as any,
    close: () => { closes++; }, storyUpdated: () => { updates++; },
  });
  return workspace.bridge;
}
beforeEach(() => { open(); });
const saves = () => sent.filter(message => message.type === 'rw:store-set' && message.key === scope) as Extract<FrontendMessage, { type: 'rw:store-set' }>[];
/** What main.js saves: its state, checked the same way. */
function edit(bridge: any, change: Record<string, unknown>) {
  const state = normalizeState(bridge.load(), { strict: true, nativeMode: true });
  Object.assign(state.values, change);
  bridge.save(state);
}

test('has every function main.js calls', async () => {
  const main = await Bun.file(new URL('../../upstream/ui/main.js', import.meta.url)).text();
  const names = new Set([...main.matchAll(/bridge\??\.([a-zA-Z]+)/g), ...main.matchAll(/fromChat\('([a-zA-Z]+)'\)/g)].map(match => match[1]!));
  expect(names.size).toBeGreaterThan(30);
  for (const name of names) expect(name in workspace.bridge ? name : `missing: ${name}`).toBe(name);
});

test('reads the story at once', () => {
  const { bridge } = workspace;
  expect(workspace.scope).toBe(scope);
  expect(bridge.hasChat).toBe(true);
  expect(bridge.presetMode).toBe('release');
  expect(bridge.presetName).toBe(chat.presetName);
  for (const name of ['readWorldState', 'readBonds', 'readQuests', 'readBody', 'readRivals', 'readFamily', 'readRelations', 'readReputation', 'readAbilities', 'readNotebook', 'readSeeds']) {
    expect([name, JSON.stringify(bridge[name]()).includes('"replies":[{')]).toEqual([name, true]);
  }
  expect(bridge.readColors().story.map((pick: any) => pick.name)).toEqual(['Mira', 'Tomas']);
  expect(bridge.lookupFamilyCards('Mira')).toBeObject();
  expect(bridge.dock.on).toBe(false);
  expect(bridge.readStoryUpdates([])).toBeObject();
});

test('a save is sent with the revision it stands on', () => {
  open({ store: [{ key: scope, value: core.storage.getItem(scope)!, rev: 7 }] });
  edit(workspace.bridge, { 'bodyState.enabled': false });
  expect(saves()).toHaveLength(1);
  expect(saves()[0]).toMatchObject({ clientId: 'frame', baseRev: 7 });
  expect(JSON.parse(saves()[0]!.value!).values['bodyState.enabled']).toBe(false);
  expect(workspace.outdated()).toBe(false);
});

test('a refused save leaves the page outdated, and saving again says why', () => {
  const { bridge } = workspace;
  edit(bridge, { 'bodyState.enabled': false });
  const theirs = saves()[0]!.value!.replace('"bodyState.enabled":false', '"bodyState.enabled":true');
  expect(workspace.receive({ type: 'rw:store-conflict', id: saves()[0]!.id, origin: 'frame', entry: { key: scope, value: theirs, rev: 9 } })).toBe('applied');
  expect(workspace.outdated()).toBe(true);
  const mine = JSON.parse(saves()[0]!.value!);
  expect(() => bridge.save(mine)).toThrow('A newer workspace exists');
  expect(saves()).toHaveLength(1);
  expect(core.storage.getItem(scope)).toBe(theirs);
});

test('the backend’s answers are kept for the page, which draws synchronously', async () => {
  const { bridge } = workspace;
  expect(bridge.readReleaseStatus()).toEqual({ state: 'selected-awaiting-request' });
  await workspace.refreshStatus();
  expect(bridge.readReleaseStatus()).toEqual({ state: 'complete' });
  expect(updates).toBe(1);
  await workspace.refreshStatus();
  expect(updates).toBe(1);
  answers.publicContextStatus = { kind: 'world', state: 'queued' };
  expect(await bridge.queuePublicContext({ kind: 'world' })).toBe(true);
  await Bun.sleep(1);
  expect(bridge.publicContextStatus()).toEqual({ kind: 'world', state: 'queued' });
  expect(await bridge.presetEdited()).toBe(true);
  expect(await bridge.useRelease({ restore: true, more: 1 })).toEqual({ state: 'added' });
  expect(calls).toContainEqual(['useRelease', { restore: true }]);
  expect(await bridge.requestStoryUpdate('body')).toBe(true);
  expect((await bridge.readActiveLore()).books).toHaveLength(1);
});

test('without the preset nothing is asked, and the page hears that it is off', async () => {
  const bridge = open({ context: { ...chat, presetName: 'Default', presetActive: false } });
  await workspace.refreshStatus();
  expect(bridge.readReleaseStatus()).toEqual({ state: 'not-selected' });
  expect(bridge.presetMode).toBeNull();
  expect(await bridge.presetEdited()).toBe(false);
  expect(calls.map(call => call[0])).toEqual(['publicContextStatus']);
});

test('without a chat it holds the settings of new chats', () => {
  const bridge = open({ context: noChat, messages: [] });
  expect(bridge.hasChat).toBe(false);
  expect(bridge.load().values).toBeObject();
  expect(bridge.readWorldState()).toBeNull();
  expect(bridge.requestStoryUpdate('body')).toBe(false);
  expect(calls).toEqual([]);
  expect(workspace.scope).toContain('"home"');
});

test('another chat is left to the window around the frame', () => {
  const other = { ...chat, chatId: 'chat-2' };
  expect(workspace.receive({ type: 'rw:snapshot', snapshot: snapshot({ seq: 2, context: other }) })).toBe('ignored');
  expect(workspace.receive({ type: 'rw:context', chatId: 'chat-1', seq: 2, context: { ...chat, personaId: 'persona-2' } })).toBe('ignored');
  expect(workspace.bridge.hasChat).toBe(true);
  const before = workspace.bridge.readWorldState().replies.length;
  expect(workspace.receive({ type: 'rw:messages', chatId: 'chat-1', seq: 2, from: messages.length, messages: [{ ...messages[1]!, lumiId: 'x', send_date: '2026-12-05T00:00:00.000Z' }] })).toBe('applied');
  expect(workspace.bridge.readWorldState().replies.length).toBeGreaterThan(before);
});

test('Dev mode is not there', async () => {
  expect(() => workspace.bridge.devState()).toThrow('unavailable');
  await expect(workspace.bridge.devLoad()).rejects.toThrow('unavailable');
});

test('Save & Close is asked of the frame, after the save', async () => {
  workspace.bridge.close();
  expect(closes).toBe(0);
  await Bun.sleep(5);
  expect(closes).toBe(1);
});
