import { expect, test } from 'bun:test';
import { convertPreset, differs, shippedPresets } from '../../../src/backend/preset';

const names = Object.keys(shippedPresets), blocks = (name: string): any[] => convertPreset(shippedPresets[name], name).prompt_order!;
// Shows: there is no place for the card's text, so Lumiverse puts it at the very end (prompt-assembly.service.ts:3839).
test.each(names)('%s has the card\'s post-history instructions before its own last blocks', name => {
  const all = blocks(name), at = all.findIndex(block => block.marker === 'post_history_instructions');
  expect(at).toBeGreaterThan(all.findIndex(block => block.marker === 'chat_history'));
  expect(at).toBeLessThan(all.findIndex(block => block.id === 'radiance-within-holo-planning'));
  expect(all[at]).toMatchObject({ content: '', role: 'system', enabled: true, isLocked: true });
  expect(all.some(block => block.marker === 'jailbreak')).toBe(false);
});
// Guard, passes now: the form of Lumiverse's own import, and of earlier versions of the port, is not edited; with a text of one's own it is.
test.each(names)('%s in the older form is not edited', name => {
  const preset: any = convertPreset(shippedPresets[name], name), block = preset.prompt_order.find((item: any) => ['jailbreak', 'post_history_instructions'].includes(item.marker));
  Object.assign(block, { marker: 'jailbreak', isLocked: false });
  expect(differs(preset)).toBe(false);
  block.content = 'Be brief.';
  expect(differs(preset)).toBe(true);
});
