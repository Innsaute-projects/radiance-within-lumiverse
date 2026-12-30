// The in-chat windows' logic that needs no page. What they draw and do is in browser.ts (a real Chrome) and real.ts
// (a real Lumiverse).
import { describe, expect, test } from 'bun:test';
import { HIDDEN_BLOCK_TAGS } from '#up/ui/reply-blocks.js';
import { RELEASE_MESSAGES } from '#up/host-buttons.js';
import type { StMessage } from '../../src/shared/contract.ts';
import { createMarks } from '../../src/frontend/inchat/character-bar.ts';
import { PERMISSIONS } from '../../src/frontend/inchat/drawer.ts';
import { browserMemory } from '../../src/frontend/inchat/local.ts';
import { CARD_RULES } from '../../src/frontend/inchat/megumin.ts';
import { besideDrawer, isSheet, windowRect } from '../../src/frontend/inchat/place.ts';
import { createReaders } from '../../src/frontend/inchat/readers.ts';
import { presetOutcome, presetWorked, useRadiancePreset } from '../../src/frontend/inchat/use-preset.ts';
import { firstParagraph, openBlock, plain, tailStart, updateNames, VEILED_TAGS, wholeBlocks } from '../../src/frontend/inchat/veil.ts';
import { beatingAt, bodyStage, type Hurt } from '../../src/frontend/inchat/wound.ts';
import manifest from '../../spindle.json';
import { backend } from './stand-in-client.ts';
import { message, reply, story } from './story.ts';

describe('the veil', () => {
  test('takes every update block, and leaves what a card may draw itself', () => {
    for (const tag of (HIDDEN_BLOCK_TAGS as string[]).filter(name => name.endsWith('_Update'))) expect(VEILED_TAGS).toContain(tag);
    expect(VEILED_TAGS).toContain('Notebook');
    for (const tag of ['Blocks', 'CYOA', 'Character_Sheet', 'World_State', 'NPC_Inner_Chatter']) expect(VEILED_TAGS).not.toContain(tag);
  });
  test('finds a block without its end', () => {
    const body = (text: string) => openBlock(text)?.body ?? null;
    expect(body('Text.\n<World_Update>\nLoc: Inn\n</World_Update>')).toBeNull();
    expect(openBlock('Text.\n<World_Update>\nLoc: Inn')).toEqual({ before: 'Text.\n', body: '\nLoc: Inn', readable: false });
    expect(body('Text.\n<bonds_update>\nA\n</Bonds_Update>\n<Notebook>\nTruth: x')).toBe('\nTruth: x');
    expect(body('Text about <Blocks> and <World_State>.')).toBeNull();
    expect(body('Text. <!-- <World_Update>\nLoc: Inn -->')).toBeNull();
    expect(openBlock('Text.\n<World_Update>\n [{"a":1')?.readable).toBe(true);
  });
  test('a block without its end stops with its paragraph', () => {
    expect(firstParagraph('\nLoc: Inn\nClock: 21:15\n\nShe looks up.\n\nMore.')).toBe('\nLoc: Inn\nClock: 21:15');
    expect(firstParagraph('\r\nLoc: Inn\r\n \r\nShe looks up.')).toBe('\r\nLoc: Inn');
    expect(firstParagraph('\nLoc: Inn')).toBe('\nLoc: Inn');
    expect(firstParagraph('\n\nLoc: Inn')).toBe('');
  });
  test('knows every kind of update, listed or not', () => {
    expect(updateNames('<World_Update>a</World_Update> <Weather_Update>b <CYOA>c</CYOA>')).toEqual(['world_update', 'weather_update']);
    expect(wholeBlocks('<!-- <Weather_Update>a</Weather_Update> --> <weather_update>b</Weather_Update> <Weather_Update>[c]</Weather_Update>', ['weather_update'])).toEqual(['b']);
  });
  test('finds its lines in the drawn text, whatever happened to marks and spaces', () => {
    const before = plain('She said “no”.'), body = plain('\nTruth+: **T1** Tomas-sold\nthe "route".'), shown = plain('She said “no”.  Truth+: T1 Tomas—sold the route.');
    expect(tailStart(shown, before, body)).toBe(before.length);
    // The page is a little behind the text that streams in.
    expect(tailStart(shown.slice(0, -5), before, body, true)).toBe(before.length);
    expect(tailStart(before + 't', before, body, true)).toBe(before.length);
    // One letter that is the story's own, before the block is there.
    expect(tailStart('sheletit', 'sheletitgoandsmiles', 'truth', true)).toBe(-1);
    // Changed further on: its beginning, or the end of what is before it, is enough when it is long enough to be sure.
    const long = 'truthtomassoldtheroutetothebanditsatthefordbeforewinter';
    expect(tailStart(`shesmiles${long}xyz`, 'shesmiles', `${long}abc`)).toBe(9);
    expect(tailStart('shesmilesatyouinthedoor1x2y3z', 'shesmilesatyouinthedoor', 'abcdefgh')).toBe(23);
    expect(tailStart('shesmiles', 'shesmiles', long)).toBe(-1);
    expect(tailStart('she', 'she', '')).toBe(-1);
  });
});

describe('places', () => {
  const screen = { width: 1440, height: 900 };
  test('the window opens where it was left, and always inside the screen', () => {
    expect(windowRect({}, screen)).toEqual({ x: 277, y: 68, width: 1120, height: 820 });
    expect(windowRect({ left: 40, top: 50, width: 700, height: 500 }, screen)).toEqual({ x: 40, y: 50, width: 700, height: 500 });
    const small = windowRect({ left: 1300, top: 800, width: 1120, height: 820 }, { width: 800, height: 600 });
    expect(small).toEqual({ x: 12, y: 12, width: 776, height: 576 });
    expect(windowRect({ left: 40, top: 50, width: 700, height: 500, big: true }, screen)).toEqual({ x: 29, y: 27, width: 1382, height: 846 });
    // Where the usual place does not hold it, in the middle, and at most 96 percent high.
    expect(windowRect({}, { width: 1440, height: 800 })).toEqual({ x: 160, y: 16, width: 1120, height: 768 });
    expect(isSheet({ width: 390, height: 844 })).toBe(true);
    expect(isSheet(screen)).toBe(false);
  });
  test('beside the drawer, or not at all', () => {
    const rect = windowRect({}, screen);
    expect(besideDrawer(rect, screen, { left: 1020, right: 1440 })).toMatchObject({ x: 12, width: 996 });
    expect(besideDrawer(rect, screen, { left: 0, right: 420 })).toMatchObject({ x: 432, width: 996 });
    expect(besideDrawer(rect, { width: 390, height: 844 }, { left: 0, right: 390 })).toBeNull();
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
});

describe('what the window reads', () => {
  const open = (dock: Record<string, unknown>) => {
    const back = backend({ settings: { dock } }), readers = createReaders(back.client);
    expect(readers.world()).toBeNull();
    back.connect();
    return { back, readers, clock: () => readers.world().view.scene.clock };
  };
  test('in the background: while a story reply is written, what it was told', () => {
    const { back, readers, clock } = open({ on: true }), next = reply('Morning.', { World_Update: ['Clock: 08:10'] });
    expect(clock()).toBe('23:05');
    back.messages(7, [message(true, 'I sleep.')]);
    back.generating(true, 'normal', next.lumiId);
    back.messages(8, [next]);
    expect(readers.writing()).toBe(true);
    expect(clock()).toBe('23:05');
    // Another reply begins before anybody said that this one has ended: it was told of it.
    const other = reply('Noon.', { World_Update: ['Clock: 12:00'] });
    back.generating(true, 'normal', other.lumiId);
    back.messages(9, [other]);
    expect(clock()).toBe('08:10');
    back.generating(false);
    expect(clock()).toBe('12:00');
    // A line written for you, or a question of another extension, holds nothing.
    back.generating(true, 'impersonate');
    expect(readers.writing()).toBe(false);
    back.messages(10, [reply('Dusk.', { World_Update: ['Clock: 18:00'] })]);
    expect(clock()).toBe('18:00');
    readers.dispose();
  });
  test('nothing is held for a window that is not in the background, or not any more', () => {
    const { back, readers, clock } = open({ on: false });
    back.generating(true, 'continue');
    expect([readers.generating(), readers.writing()]).toEqual([true, false]);
    // Switched on meanwhile, it begins with the next reply.
    back.settings({ dock: { on: true } });
    expect(readers.writing()).toBe(false);
    back.generating(false); back.generating(true, 'continue');
    expect(readers.writing()).toBe(true);
    back.messages(6, [{ ...back.chat()[6]!, mes: reply('Late.', { World_Update: ['Clock: 23:50'] }).mes }]);
    expect(clock()).toBe('23:05');
    back.settings({ dock: { on: false } });
    expect(readers.writing()).toBe(false);
    expect(clock()).toBe('23:50');
    readers.dispose();
  });
});

describe('the preset', () => {
  const page = (invoke: (...args: any[]) => unknown) => ({ host: { surfaces: { invoke } } }) as any;
  test('the backend adds it and Lumiverse selects it', async () => {
    const back = backend(), asked: unknown[] = [];
    expect(await useRadiancePreset(page((...args) => { asked.push(args); }), back.client, { restore: true })).toEqual({ state: 'selected' });
    expect(back.calls).toEqual([{ method: 'useRelease', args: [{ restore: true }] }]);
    expect(asked).toEqual([[{ kind: 'entity_action', id: 'switch_preset' }, { presetId: 'preset-rw' }]]);
  });
  test('it says so when a step fails, and never throws', async () => {
    const back = backend(), never = () => { throw new Error('not asked'); };
    expect(await useRadiancePreset(page(async () => { throw new Error('HOST_ACTION_UNAVAILABLE'); }), back.client)).toEqual({ state: 'not-selected' });
    expect(await useRadiancePreset({ host: {} } as any, back.client)).toEqual({ state: 'not-selected' });
    back.answers.useRelease = { state: 'unavailable' };
    expect(await useRadiancePreset(page(never), back.client)).toEqual({ state: 'unavailable' });
    delete back.answers.useRelease;
    expect(await useRadiancePreset(page(never), back.client)).toEqual({ state: 'unavailable' });
  });
  // That none of them name SillyTavern is the build's doing: tests/workspace/patches.test.ts.
  test('every outcome has upstream’s words', () => {
    expect(presetOutcome('added')).toBe(RELEASE_MESSAGES.added);
    for (const state of [...Object.keys(RELEASE_MESSAGES), 'something new']) {
      expect(presetOutcome(state)).toMatch(/\.$/);
    }
    expect(['added', 'selected', 'changed', 'not-selected', 'unavailable'].map(presetWorked)).toEqual([true, true, true, false, false]);
  });
});

test('the drawer tab says what each permission is for', () => {
  expect(Object.keys(PERMISSIONS).sort()).toEqual([...manifest.permissions].sort());
});

describe('beside Megumin Suite', () => {
  test('takes every rule of upstream’s for the cards under replies, for where they are in Lumiverse', () => {
    const rules = CARD_RULES.split('\n');
    expect(rules).toHaveLength(6);
    for (const rule of rules) expect(rule).toStartWith('.meg-blocks-inject .meg-blocks');
    expect(CARD_RULES).not.toMatch(/#chat|radiance-hud/);
  });
});

describe('the wound that goes on beating', () => {
  const body = (parts: { regions?: object[]; organs?: object[]; blood?: number }) => ({ 'bodyState.regions': parts.regions ?? [], 'bodyState.organs': parts.organs ?? [], 'bodyState.trackers': [{ id: 'blood', label: 'Blood', value: parts.blood ?? 5000, max: 5000 }] });
  const arm = (severity: string, conditions: string[] = []) => body({ regions: [{ id: 'left_arm', severity, conditions, note: '' }] });
  const all = { told: new Set(['regions:left_arm', 'organs:liver']), drained: true }, stage = (view: unknown, hurt: Pick<Hurt, 'told' | 'drained'> = all) => bodyStage(view, hurt);
  test('how bad it stands with the body, in the stages of the notices', () => {
    expect([null, body({}), arm('light'), arm('injured'), arm('severe'), arm('critical')].map(view => stage(view))).toEqual([0, 0, 0, 1, 2, 3]);
    // Looked after, only what can still kill counts; and not while it bleeds.
    expect([arm('severe', ['bandaged']), arm('severe', ['bandaged', 'bleeding']), arm('critical', ['treated'])].map(view => stage(view))).toEqual([0, 2, 3]);
    expect(stage(body({ organs: [{ id: 'liver', severity: 'injured', conditions: [], note: '' }] }))).toBe(2);
    expect([4500, 4200, 3400, 2900].map(blood => stage(body({ blood })))).toEqual([0, 1, 2, 3]);
    // A loss alone never heals, so it counts only when asked for. What can still be mended about it counts always.
    const eye = (severity: string, conditions: string[] = []) => body({ organs: [{ id: 'left_eye', severity, conditions, note: '' }] }), told = { told: new Set(['regions:left_arm', 'organs:left_eye']) };
    expect([arm('lost'), eye('lost')].flatMap(view => [bodyStage(view, told), bodyStage(view, told, true)])).toEqual([0, 1, 0, 1]);
    expect([arm('lost', ['bleeding']), arm('lost', ['infection']), eye('lost', ['bleeding']), eye('severe')].map(view => bodyStage(view, told))).toEqual([3, 2, 2, 1]);
    // From before the story: no reply told of the leg, and none took the blood.
    expect(stage(body({ regions: [{ id: 'right_leg', severity: 'lost', conditions: [], note: '' }] }))).toBe(0);
    expect(stage(body({ blood: 2900 }), { ...all, drained: false })).toBe(0);
  });
  test('the newest notice, while it is as bad as that says', () => {
    const hurt: Hurt = Object.assign(new Map([[3, { stage: 3 }], [7, { stage: 2 }]]), all);
    expect([beatingAt(hurt, () => arm('severe'), 9), beatingAt(hurt, () => arm('critical'), 9), beatingAt(hurt, () => arm('injured'), 9), beatingAt(hurt, () => null, 9)]).toEqual([7, 7, 0, 0]);
    expect([beatingAt(null, () => arm('critical'), 9), beatingAt(new Map(), () => arm('critical'), 9)]).toEqual([0, 0]);
    // The notice of a loss: under the chat's last message, and no longer.
    const lost: Hurt = Object.assign(new Map([[7, { stage: 1 }]]), all);
    expect([7, 8].map(size => beatingAt(lost, () => arm('lost'), size))).toEqual([7, 0]);
  });
});
