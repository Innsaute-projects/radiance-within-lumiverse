// What others rely on, as exact items: the lines of the prompts, the fields of messages and saved files, the notices,
// and the blocks of the presets. snapshot/ holds what was agreed. A difference passes only when a line of
// tasks/approved-changes/*.tsv names it exactly: kind, scenario (or *), item, line of decisions.md.
//   scripts/bun.sh tests/contracts/contracts.ts --list       every difference once, with the scenarios it is in
//   scripts/bun.sh tests/contracts/contracts.ts --update     takes today's behaviour as agreed (the orchestrator after a merge,
//                                                            or whoever moves the port to a newer original: docs/UPDATING.md)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { digest } from '../scope/pages.ts';
import { engine, type Areas } from '../scope/engine.ts';

const root = join(import.meta.dir, '..', '..'), SNAPSHOT = join(import.meta.dir, 'snapshot');
export interface Difference { kind: string; scenario: string; item: string }

/** Areas as pinned. A preset is long and mostly upstream's own text, so its blocks are pinned by a hash. */
export async function current(): Promise<Areas> {
  const areas = await engine();
  for (const area of Object.keys(areas)) if (area.startsWith('preset ')) {
    const { prompt_order, ...rest } = JSON.parse(areas[area]!.replace(/<now>/g, '0'));
    areas[area] = [...(prompt_order as any[]).map((block, i) => `block ${i + 1} ${block.name}: ${digest(JSON.stringify(block))}`), `everything else: ${digest(JSON.stringify(rest))}`].join('\n');
  }
  return areas;
}
const file = (area: string) => `${area.replace(/[^\w.-]+/g, '_')}.txt`;
export function agreed(): Areas {
  return Object.fromEntries(readdirSync(SNAPSHOT).map(name => { const text = readFileSync(join(SNAPSHOT, name), 'utf8'), cut = text.indexOf('\n'); return [text.slice(0, cut), text.slice(cut + 1, -1)]; }));
}

/** `+ line` came, `- line` went, `order` when only the order changed. */
export function differences(before: Areas, after: Areas): Difference[] {
  const found: Difference[] = [];
  for (const area of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[area] === after[area]) continue;
    const [kind, ...rest] = area.split(' '), scenario = rest.join(' ') || '-', left = new Map<string, number>();
    for (const line of before[area]?.split('\n') ?? []) left.set(line, (left.get(line) ?? 0) - 1);
    for (const line of after[area]?.split('\n') ?? []) left.set(line, (left.get(line) ?? 0) + 1);
    const items = [...left].filter(([, n]) => n).map(([line, n]) => `${n > 0 ? '+' : '-'} ${line}`.replaceAll('\t', ' '));
    for (const item of items.length ? items : ['order']) found.push({ kind: kind!, scenario, item });
  }
  return found;
}

/** The whole item, never a part of it: a short approval must not let other changes through. */
export const approves = (rows: string[][], { kind, scenario, item }: Difference): boolean =>
  rows.some(row => row[0] === kind && (row[1] === '*' || row[1] === scenario) && row[2] === item && !!row[3]?.trim());

export function approvals(): string[][] {
  const folder = join(root, 'tasks', 'approved-changes');
  return !existsSync(folder) ? [] : readdirSync(folder).filter(name => name.endsWith('.tsv'))
    .flatMap(name => readFileSync(join(folder, name), 'utf8').split('\n')).filter(line => line && !line.startsWith('#')).map(line => line.split('\t'));
}

if (import.meta.main) {
  if (process.argv[2] === '--list') {
    const where = new Map<string, string[]>();
    for (const { kind, scenario, item } of differences(agreed(), await current())) { const line = `${kind}: ${item}`; where.set(line, [...where.get(line) ?? [], scenario]); }
    for (const [line, scenarios] of where) console.log(`${line}\n    in ${scenarios.join(', ')}`);
    console.log(`${where.size} different lines`);
    process.exit(0);
  }
  if (process.argv[2] !== '--update') { console.error('usage: contracts.ts --list | --update'); process.exit(2); }
  const areas = await current();
  await rm(SNAPSHOT, { recursive: true, force: true }); await mkdir(SNAPSHOT);
  for (const [area, text] of Object.entries(areas)) await Bun.write(join(SNAPSHOT, file(area)), `${area}\n${text}\n`);
  console.log(`${Object.keys(areas).length} areas pinned in tests/contracts/snapshot`);
  process.exit(0);
}
