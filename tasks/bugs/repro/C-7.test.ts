import { expect, test } from 'bun:test';
import { convertPreset, differs, shippedPresets } from '../../../src/backend/preset';

// Shows: a block limited to characters with a tag is left out for the others, and still does not count as edited.
test('a block limited to some characters counts as edited', () => {
  const name = 'Radiance Within Holo Alpha 1', preset: any = convertPreset(shippedPresets[name], name);
  expect(differs(preset)).toBe(false);
  preset.prompt_order.find((block: any) => block.id === 'radiance-within-holo-userControl').characterTagTrigger = ['elf'];
  expect(differs(preset)).toBe(true);
});
