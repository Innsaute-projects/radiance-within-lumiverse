import { expect, test } from 'bun:test';
import { open, wait } from './w1-page';

// Shows: when only the extension restarts, SPINDLE_EXTENSION_LOADED is all the page hears, and it asks nothing.
test('a restarted extension is asked again, another one is not', async () => {
  const page = open(); page.answer(); await wait(60); const before = page.hellos().length;
  page.tell('SPINDLE_EXTENSION_LOADED', { extensionId: 'another', identifier: 'x', name: 'X' }); await wait(80); const other = page.hellos().length - before;
  page.tell('SPINDLE_EXTENSION_LOADED', { extensionId: 'ours', identifier: 'radiance_within', name: 'Radiance Within' }); await wait(80);
  const ours = page.hellos().length - before; page.client.dispose();
  expect([other, ours]).toEqual([0, 1]);
});
