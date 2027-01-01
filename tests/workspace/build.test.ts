import { expect, test } from 'bun:test';
import { buildWorkspace, presetSummaries } from '../../scripts/build-workspace';
import { RELEASES } from '#up/release/contract.js';
import { publicSectionSizes } from '#up/ui/token-breakdown.js';
import { standIns } from './harness';
import { join } from 'node:path';
import { applyPatches } from '../../scripts/patches';
import { PICTURE } from '../../src/shared/pictures';

test('the page is one file that loads nothing', async () => {
  const html = await buildWorkspace({ plugins: [standIns] });
  expect(Buffer.byteLength(html)).toBeLessThan(3_400_000);
  // The script is the last thing in the page, so nothing inside it may look like its end.
  expect(html.match(/<\/script/gi)).toHaveLength(1);
  const markup = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  expect(markup.length).toBeLessThan(2_000);
  expect(markup).not.toMatch(/<link|<img|\ssrc=/i);
  const styles = [...html.matchAll(/<style data-from="([^"]+)">([\s\S]*?)<\/style>/g)];
  expect(styles[0]![1]).toBe('styles.css');
  expect(styles.at(-1)![1]).toBe('frame.css');
  // The original's sheet for phones and tablets wins over every page's own: nothing but the port's backgrounds after it.
  expect(styles.at(-2)![1]).toBe('phone.css');
  for (const [, name, css] of styles) expect([name, css!.match(/url\((?!\s*['"]?(?:data:|#))[^)]{0,80}/)?.[0]]).toEqual([name, undefined]);
  expect(html).toContain('<div id="app"></div>');
}, 60_000);

test('the stylesheets of the chat page ask for no file but the pictures that Lumiverse serves', async () => {
  const upstream = join(import.meta.dir, '../../upstream'), sheets = [...(await Bun.file(join(import.meta.dir, '../../src/frontend/inchat/styles.ts')).text()).matchAll(/from '#up\/([^']+\.css)'/g)].map(match => match[1]!);
  expect(sheets).toContain('host-character-state.css');
  for (const file of sheets) {
    const css = await Bun.file(join(upstream, file)).text(), pictures = [...css.matchAll(PICTURE)].map(match => match[1]!);
    expect([file, css.replace(PICTURE, '').match(/url\((?!\s*['"]?(?:data:|#|%23))[^)]{0,80}/)?.[0]]).toEqual([file, undefined]);
    // scripts/build.ts takes those of this sheet along, and character-bar.ts is the one that asks for them.
    if (file !== 'host-character-state.css') expect([file, pictures]).toEqual([file, []]);
    else for (const name of pictures) expect([name, await Bun.file(join(upstream, 'ui/assets', name)).exists()]).toEqual([name, true]);
  }
  // A rule that still asks for the page's #chat never matches inside a shadow root: the heart would stand still.
  const css = await Bun.file(join(upstream, 'host-character-state.css')).text(), notices = applyPatches('host-character-state.css', css).split('\n').filter(line => line.includes('radiance-body-'));
  expect(notices.filter(line => line.includes('.is-last ')).length).toBeGreaterThan(0);
  expect(notices.filter(line => line.includes('#chat'))).toEqual([]);
});

test('the presets are measured as upstream measures them, and as they are sent', async () => {
  const presets = await presetSummaries();
  expect(presets.map(({ label, note }) => ({ label, note }))).toEqual(RELEASES.map(({ name, note }: { name: string; note: string }) => ({ label: name, note })));
  // What upstream's popover shows until Dev mode has loaded.
  expect({ ...presets[0]!.sizes }).toEqual({ ...publicSectionSizes });
  // Counted again from the preset files themselves: every text of ours, four characters to a token.
  for (const { label, stats, sizes } of presets) {
    const file = await Bun.file(new URL(`../../upstream/release/${label}.json`, import.meta.url)).json();
    const texts: [string, number][] = file.prompts.filter((prompt: any) => prompt.identifier.startsWith('radiance-within-holo-')).map((prompt: any) => [prompt.identifier.slice(21), [...prompt.content].length]);
    const sum = (keep: (key: string) => boolean) => texts.filter(([key]) => keep(key)).reduce((all, [, size]) => all + size, 0);
    const style = (key: string) => ['writing', 'formattingRules', 'banlistBuiltIn'].includes(key);
    expect([label, stats.chars, stats.tokens]).toEqual([label, sum(() => true), Math.ceil(sum(() => true) / 4)]);
    expect([label, { ...sizes }]).toEqual([label, { style: sum(style), planning: sum(key => key === 'planning'), core: sum(key => !style(key) && !['planning', 'dialogueColor'].includes(key)) }]);
  }
});
