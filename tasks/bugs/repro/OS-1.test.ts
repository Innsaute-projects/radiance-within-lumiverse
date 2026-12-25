// Shows that nothing keeps hidden blocks out of Lumiverse's memory: a story reply runs, and no regex script for it exists.
import { expect, test } from 'bun:test';
import { startBackend } from '../../../src/backend/backend';
import { FakeLumiverse } from '../../../tests/engine/fake-spindle';

/** Lumiverse's own list, as src/db/regex-operations.ts and worker-host-content-api.ts keep it. */
function withRegexScripts(host: FakeLumiverse) {
  const rows: any[] = [], calls: string[] = [];
  let ids = 0;
  const allowed = () => { if (!host.granted.has('regex_scripts')) throw new Error('PERMISSION_DENIED: regex_scripts'); };
  (host.spindle as any).regex_scripts = {
    async list({ limit = 50, offset = 0, userId }: any = {}) { allowed(); const own = rows.filter(row => row.user === userId); return { data: structuredClone(own.slice(offset, offset + limit)), total: own.length }; },
    async get(id: string, user: string) { allowed(); return structuredClone(rows.find(row => row.id === id && row.user === user) ?? null); },
    async create(input: any, user: string) { allowed(); calls.push(`create ${user}`); const row = { target: ['response'], disabled: false, ...input, id: `r${++ids}`, user, can_mutate: true }; rows.push(row); return structuredClone(row); },
    async update(id: string, input: any, user: string) { allowed(); calls.push(`update ${user} ${Object.keys(input)}`); return structuredClone(Object.assign(rows.find(row => row.id === id && row.user === user), input)); },
    async delete() { calls.push('delete'); return true; },
  };
  return { rows, calls };
}
const reply = 'She smiles.\n\n<!--\n<Notebook_Update>\ntruth: Zorblax did it\n</Notebook_Update>\n-->';
async function play(host: FakeLumiverse, chat: string) { host.say(chat, 'I sit.'); await host.generate(chat, 'normal', { text: reply }); await host.settle(100); }

test('a story reply finds the script for the memory in place, once for each account, and in no other placement', async () => {
  const host = new FakeLumiverse(), { rows, calls } = withRegexScripts(host);
  host.granted.add('regex_scripts');
  const backend = startBackend(host.spindle), chat = host.newChat();
  await play(host, chat); await play(host, chat);
  expect(calls).toEqual(['create u1']);
  expect(rows[0].placement).toEqual(['memory']);
  expect(reply.replace(new RegExp(rows[0].find_regex, rows[0].flags), rows[0].replace_string).trim()).toBe('She smiles.');
  backend.dispose();
});

test('without the permission nothing is asked for, and granting it is enough', async () => {
  const host = new FakeLumiverse(), { calls } = withRegexScripts(host), backend = startBackend(host.spindle), chat = host.newChat();
  await play(host, chat);
  expect(calls).toEqual([]);
  host.permit('regex_scripts', true); await host.settle(100);
  await play(host, chat);
  expect(calls).toEqual(['create u1']);
  backend.dispose();
});

test('one that the player deleted, switched off or edited stays so, also after a restart', async () => {
  for (const what of ['deleted', 'off', 'edited']) {
    const host = new FakeLumiverse(), { rows, calls } = withRegexScripts(host);
    host.granted.add('regex_scripts');
    let backend = startBackend(host.spindle);
    const chat = host.newChat();
    await play(host, chat);
    expect(rows, what).toHaveLength(1);
    if (what === 'deleted') rows.splice(0); else if (what === 'off') rows[0].disabled = true; else rows[0].find_regex = 'mine';
    const left = structuredClone(rows);
    host.crash(); backend.dispose(); backend = startBackend(host.spindle);
    await play(host, chat);
    expect(calls, what).toEqual(['create u1']);
    expect(rows, what).toEqual(left);
    backend.dispose();
  }
});
