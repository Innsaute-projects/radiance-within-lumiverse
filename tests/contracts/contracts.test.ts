import { expect, test } from 'bun:test';
import { agreed, approvals, approves, current, differences } from './contracts';

test('prompts, messages, saved files, notices and presets are as agreed', async () => {
  const rows = approvals(), open = differences(agreed(), await current()).filter(item => !approves(rows, item));
  expect(open.map(({ kind, scenario, item }) => `${kind}\t${scenario}\t${item}`)).toEqual([]);
}, 60_000);

test('only an exact approval counts', () => {
  const [change] = differences({ 'prompt swipe': 'a\nb' }, { 'prompt swipe': 'a\nb\nnew line' });
  expect(change).toEqual({ kind: 'prompt', scenario: 'swipe', item: '+ new line' });
  expect(approves([['prompt', 'swipe', '+ new line', '2026-12-25 D-1']], change!)).toBe(true);
  expect(approves([['prompt', '*', '+ new line', '2026-12-25 D-1']], change!)).toBe(true);
  for (const row of [['prompt', 'swipe', '+ new', 'D-1'], ['prompt', 'swipe', '', 'D-1'], ['*', 'swipe', '+ new line', 'D-1'], ['prompt', 'swipe', '+ new line', '']]) expect(approves([row], change!)).toBe(false);
  expect(differences({ 'prompt swipe': 'a\nb' }, { 'prompt swipe': 'b\na' })).toEqual([{ kind: 'prompt', scenario: 'swipe', item: 'order' }]);
});
