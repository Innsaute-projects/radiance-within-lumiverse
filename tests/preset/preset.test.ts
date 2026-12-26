import { describe, expect, test } from 'bun:test';
import type { SpindleAPI, UserPresetDTO } from 'lumiverse-spindle-types';
import { releaseNames } from '#up/release/contract.js';
import { carriesMark, checkRequest, convertPreset, installPreset, isRadiancePreset, presetEdited, shippedPresets } from '../../src/backend/preset';

const [FULL, RAYS, SHORT] = releaseNames as [string, string, string];
const DIALOGUE = 'radiance-within-holo-dialogueColor';
const copy = <T>(value: T): T => structuredClone(value);

/** The parts of spindle.presets the module uses, behaving like the host: stored as JSON, revisions checked. */
function fakeHost(failing = false) {
  const rows: (UserPresetDTO & { owner: string })[] = [];
  const warnings: string[] = [];
  let next = 0;
  const own = (id: string, userId?: string) => rows.find(row => row.id === id && row.owner === userId);
  const presets = {
    async list({ limit = 50, offset = 0, userId }: { limit?: number; offset?: number; userId?: string } = {}) {
      if (failing) throw new Error('Presets permission not granted');
      const mine = rows.filter(row => row.owner === userId);
      return { data: copy(mine.slice(offset, offset + limit)), total: mine.length };
    },
    async get(id: string, userId?: string) { return copy(own(id, userId) ?? null); },
    async create(input: any, userId?: string) {
      const row = { engine: 'classic', ...JSON.parse(JSON.stringify(input)), id: `preset-${++next}`, cache_revision: 1, created_at: next, updated_at: next, owner: userId! };
      rows.push(row);
      return copy(row);
    },
    async update(id: string, input: any, userId?: string) {
      const row = own(id, userId)!;
      const { expected_cache_revision, ...changes } = JSON.parse(JSON.stringify(input));
      if (expected_cache_revision !== row.cache_revision) throw new Error('revision conflict');
      Object.assign(row, changes, { cache_revision: row.cache_revision + 1, updated_at: ++next });
      return copy(row);
    },
  };
  const spindle = { presets, log: { warn: (message: string) => warnings.push(message) } } as unknown as SpindleAPI;
  return { spindle, rows, warnings };
}

describe.each([FULL, RAYS, SHORT])('conversion of %s', name => {
  const source = shippedPresets[name];
  const converted = convertPreset(source, name);
  const blocks = converted.prompt_order!;
  const rows: { identifier: string; enabled: boolean }[] = source.prompt_order[0].order;

  test('keeps every block, in order, with its switch', () => {
    expect(blocks.length).toBe(source.prompts.length);
    expect(blocks.map(block => block.enabled)).toEqual(rows.map(row => row.enabled));
    for (const [index, row] of rows.entries()) {
      const prompt = source.prompts.find((entry: any) => entry.identifier === row.identifier);
      expect(blocks[index]!.name).toBe(prompt.name);
      expect(blocks[index]!.content).toBe(prompt.marker ? '' : prompt.content);
      if (!blocks[index]!.marker) expect(blocks[index]!.id).toBe(row.identifier);
    }
  });

  test('every enabled prompt text is there', () => {
    const texts = source.prompts.filter((p: any) => p.content && rows.find(r => r.identifier === p.identifier)?.enabled);
    expect(texts.length).toBeGreaterThan(5);
    for (const prompt of texts) {
      expect(blocks.filter(block => block.enabled && block.content === prompt.content)).toHaveLength(1);
    }
  });

  test('markers and placement around the history', () => {
    const history = blocks.findIndex(block => block.marker === 'chat_history');
    expect(history).toBeGreaterThan(0);
    expect(blocks.slice(0, history + 1).every(block => block.position === 'pre_history')).toBe(true);
    expect(blocks.slice(history + 1).filter(block => !block.marker).every(block => block.position === 'post_history')).toBe(true);
    expect(blocks.filter(block => block.marker).map(block => block.marker)).toEqual(['main_prompt', 'world_info_before',
      'persona_description', 'char_description', 'char_personality', 'scenario', 'world_info_after', 'dialogue_examples',
      'chat_history', 'enhance_definitions', 'nsfw_prompt', 'post_history_instructions']);
  });

  // With no place for the card's text, Lumiverse puts it at the very end of the request.
  test('the card\'s post-history instructions come before the release\'s last blocks', () => {
    const at = blocks.findIndex(block => block.marker === 'post_history_instructions');
    expect(at).toBeGreaterThan(blocks.findIndex(block => block.marker === 'chat_history'));
    expect(at).toBeLessThan(blocks.findIndex(block => block.id === 'radiance-within-holo-planning'));
    expect(blocks[at]).toMatchObject({ content: '', role: 'system', enabled: true, isLocked: true });
  });

  test('only {{user}} and {{char}} macros', () => {
    const macros = JSON.stringify(blocks.map(block => block.content)).match(/\{\{[^}]*\}\}/g) ?? [];
    expect(macros.filter(macro => macro !== '{{user}}' && macro !== '{{char}}')).toEqual([]);
  });

  test('prompt behaviour texts and our mark', () => {
    const behaviour = (converted.prompts as any).promptBehavior;
    expect(behaviour.continueNudge).toBe(source.continue_nudge_prompt);
    expect(behaviour.groupNudge).toBe(source.group_nudge_prompt);
    expect(behaviour.impersonationPrompt).toBe(source.impersonation_prompt);
    expect(behaviour.newChatPrompt).toBe('');
    expect(behaviour.newGroupChatPrompt).toBe('');
    expect((converted.metadata as any).radiance_within).toEqual({ release: name, version: expect.any(String) });
  });
});

test('detection', () => {
  expect(isRadiancePreset(null)).toBe(false);
  expect(isRadiancePreset({ name: 'Mine' })).toBe(false);
  // By its name alone, as upstream: a renamed copy of ours is somebody's own preset.
  expect(isRadiancePreset(Object.assign({ name: 'Renamed' }, { metadata: { radiance_within: { release: FULL, version: '0' } } }))).toBe(false);
  for (const name of [FULL, RAYS, SHORT, 'Radiance Within v3.2.1']) expect(isRadiancePreset({ name })).toBe(true);
  expect(carriesMark({ release: FULL })).toBe(true); expect(carriesMark({})).toBe(false); expect(carriesMark(undefined)).toBe(false);
});

describe('install', () => {
  test('adds once, then finds it, per user', async () => {
    const host = fakeHost();
    const [first, second] = await Promise.all([installPreset(host.spindle, 'a'), installPreset(host.spindle, 'a')]);
    expect(first).toEqual({ state: 'added', presetId: 'preset-1' });
    expect(second).toEqual({ state: 'selected', presetId: 'preset-1' });
    expect((await installPreset(host.spindle, 'b')).state).toBe('added');
    expect((await installPreset(host.spindle, 'a', { name: SHORT })).state).toBe('added');
    expect(host.rows.map(row => [row.owner, row.name])).toEqual([['a', FULL], ['b', FULL], ['a', SHORT]]);
  });

  test('an edited copy is only rewritten on restore, and keeps samplers', async () => {
    const host = fakeHost();
    const { presetId } = await installPreset(host.spindle, 'a');
    const row = host.rows[0]!;
    const marker = row.prompt_order.find(block => block.marker === 'chat_history')!.id;
    row.prompt_order[1]!.content = 'changed';
    row.prompt_order.push({ ...row.prompt_order[1]!, id: 'extra' });
    (row.parameters as any).samplerOverrides.temperature = 0.3;
    (row.prompts as any).completionSettings.assistantPrefill = 'Sure';
    (row.prompts as any).completionSettings.useSystemPrompt = false;
    row.metadata.modelProfiles = { x: 1 };

    expect((await installPreset(host.spindle, 'a')).state).toBe('changed');
    expect(row.prompt_order[1]!.content).toBe('changed');
    expect(await presetEdited(host.spindle, 'a', presetId!)).toBe(true);

    expect(await installPreset(host.spindle, 'a', { restore: true })).toEqual({ state: 'added', presetId: presetId! });
    expect(await presetEdited(host.spindle, 'a', presetId!)).toBe(false);
    expect(host.rows).toHaveLength(1);
    expect((row.parameters as any).samplerOverrides.temperature).toBe(0.3);
    expect((row.prompts as any).completionSettings.useSystemPrompt).toBe(false);
    expect(row.metadata.modelProfiles).toEqual({ x: 1 });
    expect(row.prompt_order.find(block => block.marker === 'chat_history')!.id).toBe(marker);
  });

  test('without a name it is the one in use, as upstream, and the others stay as they are', async () => {
    const host = fakeHost();
    for (const name of [FULL, RAYS]) await installPreset(host.spindle, 'a', { name });
    const full = host.rows[0]!, rays = host.rows[1]!;
    for (const row of [full, rays]) row.prompt_order[1]!.content = 'changed';
    expect(await installPreset(host.spindle, 'a', { restore: true, presetId: rays.id })).toEqual({ state: 'added', presetId: rays.id });
    expect(await presetEdited(host.spindle, 'a', rays.id)).toBe(false);
    expect(full.prompt_order[1]!.content).toBe('changed');
    // A name goes before the one in use, and one that is not shipped is no name.
    expect(await installPreset(host.spindle, 'a', { name: FULL, presetId: rays.id })).toEqual({ state: 'changed', presetId: full.id });
    expect((await installPreset(host.spindle, 'a', { name: 'Mine' })).presetId).toBe(full.id);
    // Nothing of ours in use, or one of an earlier version: the default.
    const older = await host.spindle.presets.create({ name: 'Radiance Within v3.2.1', provider: 'loom' }, 'a');
    for (const presetId of [older.id, 'gone']) expect((await installPreset(host.spindle, 'a', { presetId })).presetId).toBe(full.id);
  });

  /** The post-history block as Lumiverse's own import and earlier versions of the port leave it. */
  const older = (row: UserPresetDTO) => Object.assign((row.prompt_order as any[]).find(block => block.marker === 'post_history_instructions'), { marker: 'jailbreak', isLocked: false, id: 'the-old-id' });
  const card = (row: UserPresetDTO) => (row.prompt_order as any[]).find(block => block.id === 'the-old-id');

  test('an older copy that was not edited is brought up to date when it is used', async () => {
    const host = fakeHost();
    const { presetId } = await installPreset(host.spindle, 'a');
    const row = host.rows[0]!;
    older(row);
    (row.parameters as any).samplerOverrides.temperature = 0.3;
    const rest = copy(row.prompt_order.filter(block => block.id !== 'the-old-id'));

    expect(await presetEdited(host.spindle, 'a', presetId!)).toBe(false);
    expect(await installPreset(host.spindle, 'a')).toEqual({ state: 'selected', presetId: presetId! });
    expect(card(row)).toMatchObject({ marker: 'post_history_instructions', isLocked: true, content: '', enabled: true });
    expect(row.prompt_order.filter(block => block.id !== 'the-old-id')).toEqual(rest);
    expect((row.parameters as any).samplerOverrides.temperature).toBe(0.3);
    // Once is enough.
    const revision = row.cache_revision;
    await installPreset(host.spindle, 'a');
    expect(row.cache_revision).toBe(revision);
  });

  // It works as it is: the next press tries again.
  test('an older copy that cannot be written is still used', async () => {
    const host = fakeHost();
    const { presetId } = await installPreset(host.spindle, 'a');
    older(host.rows[0]!);
    host.spindle.presets.update = async () => { throw new Error('revision conflict'); };
    expect(await installPreset(host.spindle, 'a')).toEqual({ state: 'selected', presetId: presetId! });
    expect(card(host.rows[0]!).marker).toBe('jailbreak');
    expect(host.warnings.join('\n')).toContain('revision conflict');
    // Asked for, a restore says that it failed.
    expect((await installPreset(host.spindle, 'a', { restore: true })).state).toBe('unavailable');
  });

  test('an edited older copy stays as it is, and a restore brings it to the version shipped now', async () => {
    const host = fakeHost();
    const { presetId } = await installPreset(host.spindle, 'a');
    const row = host.rows[0]!, shipped = row.prompt_order[1]!.content, at = () => row.prompt_order.findIndex(block => block.id === 'the-old-id');
    older(row);
    const place = at();
    row.prompt_order[1]!.content = 'changed';
    (row.parameters as any).samplerOverrides.temperature = 0.3;
    (row.parameters as any).customBody = { enabled: true, rawJson: '{"mine":1}' };
    const before = copy(row);

    // "Use this preset" selects it, says it was edited, and writes nothing.
    expect(await installPreset(host.spindle, 'a')).toEqual({ state: 'changed', presetId: presetId! });
    expect(row).toEqual(before);
    expect(await presetEdited(host.spindle, 'a', presetId!)).toBe(true);

    expect(await installPreset(host.spindle, 'a', { restore: true, presetId: presetId! })).toEqual({ state: 'added', presetId: presetId! });
    expect(at()).toBe(place);
    expect(card(row)).toMatchObject({ marker: 'post_history_instructions', isLocked: true, content: '', enabled: true });
    expect(row.prompt_order[1]!.content).toBe(shipped);
    expect(row.parameters).toEqual(before.parameters);
    expect(await presetEdited(host.spindle, 'a', presetId!)).toBe(false);
  });

  test('a copy imported by hand counts', async () => {
    const host = fakeHost();
    const input = convertPreset(shippedPresets[FULL], FULL);
    delete (input.metadata as any).radiance_within;
    await host.spindle.presets.create(input, 'a');
    expect(await installPreset(host.spindle, 'a')).toEqual({ state: 'selected', presetId: 'preset-1' });
  });

  test('the preferred copy wins', async () => {
    const host = fakeHost();
    await installPreset(host.spindle, 'a');
    await host.spindle.presets.create(convertPreset(shippedPresets[FULL], FULL), 'a');
    expect((await installPreset(host.spindle, 'a', { presetId: 'preset-2' })).presetId).toBe('preset-2');
  });

  test('looks past the first page', async () => {
    const host = fakeHost();
    for (let i = 0; i < 205; i++) await host.spindle.presets.create({ name: `other ${i}`, provider: 'loom' }, 'a');
    await installPreset(host.spindle, 'a');
    expect((await installPreset(host.spindle, 'a')).state).toBe('selected');
  });

  test('unavailable without the permission', async () => {
    const host = fakeHost(true);
    expect(await installPreset(host.spindle, 'a')).toEqual({ state: 'unavailable' });
    expect(host.warnings[0]).toContain('permission');
  });
});

describe('edited check', () => {
  async function edited(change: (row: UserPresetDTO) => void): Promise<boolean> {
    const host = fakeHost();
    const { presetId } = await installPreset(host.spindle, 'a');
    change(host.rows[0]!);
    return presetEdited(host.spindle, 'a', presetId!);
  }
  const first = (row: UserPresetDTO) => row.prompt_order[1]!;

  test('the shipped one is not edited', async () => expect(await edited(() => {})).toBe(false));
  test('host fields, line endings and optional cards do not count', async () => {
    expect(await edited(row => {
      for (const block of row.prompt_order as any[]) Object.assign(block, { id: block.marker ? 'new' : block.id, color: 'red', name: 'x', group: 'g', stashId: 's' });
      first(row).content = first(row).content.replaceAll('\n', '\r\n');
      (row.prompt_order as any[]).find(block => block.id === DIALOGUE).enabled = true;
      (row.parameters as any).samplerOverrides.temperature = 2;
    })).toBe(false);
  });
  const card = (row: UserPresetDTO) => (row.prompt_order as any[]).find(block => block.marker === 'post_history_instructions');
  test('the older form of the post-history block does not count', async () => expect(await edited(row => { card(row).marker = 'jailbreak'; })).toBe(false));
  test.each<[string, (row: UserPresetDTO) => void]>([
    ['text', row => { first(row).content += ' '; }],
    ['switch', row => { first(row).enabled = false; }],
    ['role', row => { first(row).role = 'user'; }],
    ['order', row => { row.prompt_order.reverse(); }],
    ['removal', row => { row.prompt_order.pop(); }],
    ['optional text', row => { (row.prompt_order as any[]).find(block => block.id === DIALOGUE).content = ''; }],
    ['behaviour', row => { (row.prompts as any).promptBehavior.continueNudge = 'go on'; }],
    ['prefill', row => { (row.prompts as any).completionSettings.assistantPrefill = 'Sure'; }],
    ['a limit to some characters', row => { (row.prompt_order as any[]).find(block => block.id === DIALOGUE).characterTagTrigger = ['elf']; }],
    ['a text in the older post-history block', row => { Object.assign(card(row), { marker: 'jailbreak', content: 'Be brief.' }); }],
    ['the post-history block switched off', row => { card(row).enabled = false; }],
  ])('%s counts', async (_, change) => expect(await edited(change)).toBe(true));

  test('other presets and earlier versions are never edited', async () => {
    const host = fakeHost();
    for (const name of ['Other', 'Radiance Within v3.2.1']) await host.spindle.presets.create({ name, provider: 'loom' }, 'a');
    expect(await presetEdited(host.spindle, 'a', 'preset-1')).toBe(false);
    expect(await presetEdited(host.spindle, 'a', 'preset-2')).toBe(false);
    expect(await presetEdited(host.spindle, 'a', 'gone')).toBe(false);
  });
});

describe('the check of a story request', () => {
  const preset = (change: (blocks: any[]) => void = () => {}) => { const made = convertPreset(shippedPresets[FULL], FULL) as unknown as UserPresetDTO; change(made.prompt_order); return made; };
  const request = (from: UserPresetDTO) => (from.prompt_order as any[]).filter(block => block.enabled && block.content).map(block => ({ role: block.role, content: block.content.replaceAll('{{user}}', 'Ari').replaceAll('{{char}}', 'Mira').trim() })); // as the host sends them

  test('complete, incomplete, and nothing to compare with', () => {
    const shipped = preset();
    expect(checkRequest(shipped, request(shipped), 'Ari', 'Mira')).toMatchObject({ state: 'complete', ok: true, failed: [], mode: 'release' });
    const colors = preset(blocks => { blocks.find(block => block.id === DIALOGUE).enabled = true; });
    expect(checkRequest(colors, request(colors), 'Ari', 'Mira')!.state).toBe('complete');
    expect(checkRequest(colors, request(shipped), 'Ari', 'Mira')).toMatchObject({ state: 'incomplete', failed: ['dialogueColor'] });
    expect(checkRequest(shipped, request(shipped).slice(1), 'Ari', 'Mira')!.state).toBe('incomplete');
    expect(checkRequest({ ...shipped, name: 'Radiance Within v3.2.1' }, [], 'Ari', 'Mira')).toBeNull();
  });
});
