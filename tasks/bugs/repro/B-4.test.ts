import { afterAll, expect, test } from 'bun:test';
import { open, wait } from './w1-page';

// Shows: the page's brightness is only looked at when a snapshot comes, so a changed theme is never told. A stand-in document, just enough for lightPage().
const names = ['document', 'getComputedStyle', 'MutationObserver'] as const, before = names.map(name => (globalThis as any)[name]);
afterAll(() => names.forEach((name, index) => { (globalThis as any)[name] = before[index]; }));
test('a theme changed from dark to light is told once', async () => {
  let color = 'rgb(10, 10, 10)'; const watching: (() => void)[] = [], body = { parentElement: null };
  Object.assign(globalThis, {
    document: { body, documentElement: {}, querySelector: () => null }, getComputedStyle: () => ({ backgroundColor: color }),
    MutationObserver: class { constructor(private run: () => void) {} observe() { watching.push(this.run); } disconnect() {} },
  });
  const page = open(); page.answer(); const patches = () => page.said.filter(message => message.type === 'rw:settings-patch').map(message => message.patch);
  color = 'rgb(250, 250, 250)'; for (const run of watching) { run(); run(); }   // useThemeApplicator.ts: the mode, then the colors over 280 ms
  await wait(600); page.client.dispose();
  expect(patches()).toEqual([{ lightPage: true }]);
});
