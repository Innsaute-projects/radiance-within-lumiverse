// The in-chat windows' logic that needs no page. What they draw and do is in browser.ts (a real Chrome) and real.ts
// (a real Lumiverse).
import { describe, expect, test } from 'bun:test';
import { HIDDEN_BLOCK_TAGS } from '#up/ui/reply-blocks.js';
import { RELEASE_MESSAGES } from '#up/host-buttons.js';
import type { StMessage } from '../../src/shared/contract.ts';
import { createMarks, writingIndex } from '../../src/frontend/inchat/character-bar.ts';
import { PERMISSIONS } from '../../src/frontend/inchat/drawer.ts';
import { browserMemory } from '../../src/frontend/inchat/local.ts';
import { besideDrawer, dockFits, dockWidth, isSheet, windowRect } from '../../src/frontend/inchat/place.ts';
import { createReaders } from '../../src/frontend/inchat/readers.ts';
import { presetOutcome, presetWorked, useRadiancePreset } from '../../src/frontend/inchat/use-preset.ts';
import { openBlock, plain, tailStart, VEILED_TAGS } from '../../src/frontend/inchat/veil.ts';
import manifest from '../../spindle.json';
import { backend } from './stand-in-client.ts';
import { message, reply, story } from './story.ts';

describe('the veil', () => {
  test('takes every update block, and leaves what a card may draw itself', () => {
    for (const tag of (HIDDEN_BLOCK_TAGS as string[]).filter(name => name.endsWith('_Update'))) expect(VEILED_TAGS).toContain(tag);
    expect(VEILED_TAGS).toContain('Notebook');
    for (const tag of ['Blocks', 'CYOA', 'Character_Sheet', 'World_State']) expect(VEILED_TAGS).not.toContain(tag);
  });
  test('finds a block without its end', () => {
    expect(openBlock('Text.\n<World_Update>\nLoc: Inn\n</World_Update>')).toBeNull();
    expect(openBlock('Text.\n<World_Update>\nLoc: Inn')).toBe('\nLoc: Inn');
    expect(openBlock('Text.\n<bonds_update>\nA\n</Bonds_Update>\n<Notebook>\nTruth: x')).toBe('\nTruth: x');
    expect(openBlock('Text about <Blocks> and <World_State>.')).toBeNull();
  });
  test('finds its lines in the drawn text, whatever happened to marks and spaces', () => {
    const shown = plain('She said “no”.  Truth+: T1 Tomas—sold the route.'), hidden = plain('\nTruth+: **T1** Tomas-sold\nthe "route".');
    expect(shown.slice(tailStart(shown, hidden))).toBe(hidden);
    // Changed further on: its beginning is enough, when it is long enough to be sure.
    const long = 'truthtomassoldtheroutetothebanditsatthefordbeforewinter';
    expect(tailStart(`shesmiles${long}xyz`, `${long}abc`)).toBe(9);
    expect(tailStart('shesmiles', long)).toBe(-1);
    expect(tailStart('shesmilestruth', 'truthabc')).toBe(-1);
    expect(tailStart('she', '')).toBe(-1);
  });
});

describe('places', () => {
  const screen = { width: 1440, height: 900 };
  test('the window opens where it was left, and always inside the screen', () => {
    expect(windowRect({}, screen)).toEqual({ x: 277, y: 68, width: 1120, height: 820 });
    expect(windowRect({ left: 40, top: 50, width: 700, height: 500 }, screen)).toEqual({ x: 40, y: 50, width: 700, height: 500 });
    const small = windowRect({ left: 1300, top: 800, width: 1120, height: 820 }, { width: 800, height: 600 });
    expect(small).toEqual({ x: 12, y: 12, width: 776, height: 576 });
    expect(windowRect({ left: 40, top: 50, width: 700, height: 500, big: true }, screen)).toEqual({ x: 12, y: 12, width: 1416, height: 876 });
    expect(isSheet({ width: 390, height: 844 })).toBe(true);
    expect(isSheet(screen)).toBe(false);
  });
  test('beside the drawer, or not at all', () => {
    const rect = windowRect({}, screen);
    expect(besideDrawer(rect, screen, { left: 1020, right: 1440 })).toMatchObject({ x: 12, width: 996 });
    expect(besideDrawer(rect, screen, { left: 0, right: 420 })).toMatchObject({ x: 432, width: 996 });
    expect(besideDrawer(rect, { width: 390, height: 844 }, { left: 0, right: 390 })).toBeNull();
  });
  test('the dock needs room beside the chat, and no touch screen', () => {
    expect(dockFits(screen, false)).toBe(true);
    expect(dockFits(screen, true)).toBe(false);
    expect(dockFits({ width: 700, height: 900 }, false)).toBe(false);
    expect(dockWidth({})).toBe(380);
    expect(dockWidth({ dockWidth: 5000 })).toBe(720);
  });
});

describe('browser memory', () => {
  test('keeps what it can, and goes on when the browser refuses', () => {
    const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value); } };
    browserMemory(() => storage).patch({ width: 500 });
    browserMemory(() => storage).patch({ big: true });
    expect(browserMemory(() => storage).get()).toEqual({ width: 500, big: true });
    kept.set('radiance-within:hud-window', '{broken');
    expect(browserMemory(() => storage).get()).toEqual({});
    const refused = browserMemory(() => { throw new Error('SecurityError'); });
    refused.patch({ left: 3 });
    expect(refused.get()).toEqual({ left: 3 });
  });
});

describe('the Character State bar', () => {
  test('a message’s mark changes with it and with everything before it', () => {
    const chat = story(), marks = createMarks(), first = marks.of(chat);
    expect(marks.of(chat)).toEqual(first);
    const edited = chat.map((item, index) => index === 2 ? { ...item, mes: 'Edited.' } : item), second = marks.of(edited);
    expect(second.slice(0, 2)).toEqual(first.slice(0, 2));
    for (let index = 2; index < chat.length; index++) expect(second[index]).not.toBe(first[index]);
    const swiped = [...chat.slice(0, -1), { ...chat.at(-1)!, swipe_id: 1 }] as StMessage[];
    expect(marks.of(swiped).at(-1)).not.toBe(first.at(-1));
  });
  test('only the last reply is being written', () => {
    const chat = story();
    expect(writingIndex(chat, false)).toBe(-1);
    expect(writingIndex(chat, true)).toBe(6);
    expect(writingIndex([...chat, message(true, 'Hm.')], true)).toBe(-1);
  });
});

describe('what the window reads', () => {
  test('while a story reply is written, what it was told', async () => {
    const back = backend(), readers = createReaders(back.client), clock = () => readers.world().view.scene.clock;
    expect(readers.world()).toBeNull();
    back.connect();
    expect(clock()).toBe('23:05');
    const next = reply('Morning.', { World_Update: ['Clock: 08:10'] });
    back.generating(true, 'normal');
    await Bun.sleep(1);
    back.messages(7, [message(true, 'I sleep.'), next]);
    expect(readers.writing()).toBe(true);
    expect(clock()).toBe('23:05');
    back.generating(false);
    await Bun.sleep(1);
    expect(clock()).toBe('08:10');
    // A line written for you, or a question of another extension, holds nothing.
    back.generating(true, 'impersonate');
    await Bun.sleep(1);
    expect(readers.writing()).toBe(false);
    back.messages(8, [reply('Noon.', { World_Update: ['Clock: 12:00'] })]);
    expect(clock()).toBe('12:00');
    readers.dispose();
  });
});

describe('the preset', () => {
  const page = (invoke: (...args: any[]) => unknown, surfaces: unknown[] = [{ kind: 'entity_action', id: 'switch_preset' }]) => ({ host: { surfaces: { list: () => surfaces, invoke } } }) as any;
  test('the backend adds it and Lumiverse selects it', async () => {
    const back = backend(), asked: unknown[] = [];
    expect(await useRadiancePreset(page((...args) => { asked.push(args); }), back.client, { restore: true })).toEqual({ state: 'selected' });
    expect(back.calls).toEqual([{ method: 'useRelease', args: [{ restore: true }] }]);
    expect(asked).toEqual([[{ kind: 'entity_action', id: 'switch_preset' }, { presetId: 'preset-rw' }]]);
  });
  test('it says so when a step fails, and never throws', async () => {
    const back = backend(), never = () => { throw new Error('not asked'); };
    expect(await useRadiancePreset(page(async () => { throw new Error('HOST_ACTION_UNAVAILABLE'); }), back.client)).toEqual({ state: 'not-selected' });
    expect(await useRadiancePreset(page(never, []), back.client)).toEqual({ state: 'not-selected' });
    expect(await useRadiancePreset({ host: {} } as any, back.client)).toEqual({ state: 'not-selected' });
    back.answers.useRelease = { state: 'unavailable' };
    expect(await useRadiancePreset(page(never), back.client)).toEqual({ state: 'unavailable' });
    delete back.answers.useRelease;
    expect(await useRadiancePreset(page(never), back.client)).toEqual({ state: 'unavailable' });
  });
  test('every outcome has words, and none of them name SillyTavern', () => {
    for (const state of [...Object.keys(RELEASE_MESSAGES), 'something new']) {
      expect(presetOutcome(state)).toMatch(/\.$/);
      expect(presetOutcome(state)).not.toContain('SillyTavern');
    }
    expect(['added', 'selected', 'changed', 'not-selected', 'unavailable'].map(presetWorked)).toEqual([true, true, true, false, false]);
  });
});

test('the drawer tab says what each permission is for', () => {
  expect(Object.keys(PERMISSIONS).sort()).toEqual([...manifest.permissions].sort());
});
