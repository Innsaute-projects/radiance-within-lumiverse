// The browser test stands on a copy of Lumiverse's sandbox frame. This keeps the copy honest.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LUMIVERSE_SOURCE } from '../../lab/config.ts';
import { ALLOW, CSP, HEAD_STYLE, SANDBOX } from './lumiverse';

const source = join(LUMIVERSE_SOURCE, 'frontend/src/lib/spindle/sandbox-frame.ts');

test.skipIf(!existsSync(source))('the sandbox, its policy and its styles are Lumiverse’s own', async () => {
  const text = await Bun.file(source).text();
  expect(text).toContain(`iframe.setAttribute('sandbox', '${SANDBOX}')`);
  expect(text).toContain(`"${ALLOW}"`);
  expect(text.replace('script-src ${scriptSrc}', "script-src 'unsafe-inline'")).toContain(`content="${CSP}"`);
  expect(text).toContain(`<style>${HEAD_STYLE}</style>`);
});
