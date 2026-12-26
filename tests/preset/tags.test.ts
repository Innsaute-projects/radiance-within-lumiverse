// ChatContext.presetTags: whether the preset in use is made of [[tags]], which nothing fills in here (src/shared/tags-preset.ts).
import { expect, test } from 'bun:test';
import { Table } from '../engine/harness';
import { convertPreset, madeOfTags, shippedPresets } from '../../src/backend/preset';

const tagged = [{ id: 'a', content: 'Hello.', enabled: true }, { id: 'b', content: '[[prompt1]] [[main]]\n[[prompt2]]', enabled: true }];

test('known by what is in it, and the empty one of Dev mode by its name', () => {
  expect(madeOfTags({ name: 'Radiance Within V1.0 Alpha', prompt_order: tagged })).toBe(true);
  expect(madeOfTags({ name: 'Radiance Within Live', prompt_order: [] })).toBe(true);
  expect(madeOfTags({ name: 'Default', prompt_order: [{ content: 'Write [well].' }, {}] })).toBe(false);
  expect(madeOfTags({ name: 'Default' })).toBe(false);
  // The shipped ones, also when somebody renames a copy.
  for (const [name, preset] of Object.entries(shippedPresets)) expect(madeOfTags({ ...convertPreset(preset, name), name: 'My copy' })).toBe(false);
});

test('the pages hear of it with the preset, and no more once another one is chosen', async () => {
  const table = new Table(), { host } = table, chat = host.newChat();
  host.presets.set('p-tags', { id: 'p-tags', name: 'Radiance Within V1.0 Alpha', metadata: {}, prompt_order: tagged, cache_revision: 1 });
  const view = await table.view(chat), context = () => view.core.snapshot.context;
  expect('presetTags' in context()).toBe(false);
  host.set('u1', 'activeLoomPresetId', 'p-tags'); await host.settle(400);
  expect(context()).toMatchObject({ presetName: 'Radiance Within V1.0 Alpha', presetActive: false, presetTags: true });
  host.set('u1', 'activeLoomPresetId', 'p-other'); await host.settle(400);
  expect(context()).toMatchObject({ presetName: 'Something else', presetActive: false });
  expect('presetTags' in context()).toBe(false);
});

test('a reply that comes with such a preset, unannounced, says so too', async () => {
  const table = new Table(), { host } = table, chat = host.newChat();
  host.presets.set('p-tags', { id: 'p-tags', name: 'Radiance Within V1.0 Alpha', metadata: {}, prompt_order: tagged, cache_revision: 1 });
  const view = await table.view(chat);
  expect(view.core.snapshot.context.presetActive).toBe(true);
  (host.settings as Map<string, unknown>).set('u1 activeLoomPresetId', 'p-tags');
  await table.play(chat, 'One.', 'A.'); await host.settle(100);
  expect(view.core.snapshot.context).toMatchObject({ presetActive: false, presetTags: true });
});
