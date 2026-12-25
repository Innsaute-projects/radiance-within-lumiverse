// bun tests/scope/probe.ts <folder>: writes what this source tree does, one file for each area, and screenshots.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { engine } from './engine.ts';
import { pages } from './pages.ts';

const out = process.argv[2]!;
await mkdir(join(out, 'areas'), { recursive: true });
const found = await Promise.all([engine().catch(error => ({ 'engine story': `could not be played: ${error?.stack ?? error}` })), pages(join(out, 'shots')).catch(error => ({ pages: `could not be opened: ${error?.stack ?? error}` }))]);
for (const [area, text] of Object.entries(Object.assign({}, ...found) as Record<string, string>)) await Bun.write(join(out, 'areas', `${area.replace(/[^\w.-]+/g, '_')}.txt`), `${text}\n`);
process.exit(0);
