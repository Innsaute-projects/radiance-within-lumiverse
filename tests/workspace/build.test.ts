import { expect, test } from 'bun:test';
import { buildWorkspace } from '../../scripts/build-workspace';
import { standIns } from './harness';

test('the page is one file that loads nothing', async () => {
  const html = await buildWorkspace({ plugins: [standIns] });
  expect(Buffer.byteLength(html)).toBeLessThan(2_500_000);
  // The script is the last thing in the page, so nothing inside it may look like its end.
  expect(html.match(/<\/script/gi)).toHaveLength(1);
  const markup = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  expect(markup.length).toBeLessThan(2_000);
  expect(markup).not.toMatch(/<link|<img|\ssrc=/i);
  const styles = [...html.matchAll(/<style data-from="([^"]+)">([\s\S]*?)<\/style>/g)];
  expect(styles[0]![1]).toBe('styles.css');
  expect(styles.at(-1)![1]).toBe('frame.css');
  for (const [, name, css] of styles) expect([name, css!.match(/url\((?!\s*['"]?(?:data:|#))[^)]{0,80}/)?.[0]]).toEqual([name, undefined]);
  expect(html).toContain('<div id="app"></div>');
}, 60_000);
