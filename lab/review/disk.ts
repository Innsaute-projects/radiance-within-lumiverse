import { Table, change } from '/home/claude/radiance-within-lumiverse/tests/engine/harness';
const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
await change(view.client, host, v => { v['world.currencies'] = ['royal coin']; });
host.fullDisk = true;
const t = Date.now();
await change(view.client, host, v => { v['world.currencies'] = ['royal coin', 'an evening of edits']; });
await host.settle(8000);
host.fullDisk = false;               // space again, but nothing tries any more
await host.settle(3000);
console.log('page shows      :', view.core.values()!['world.currencies']);
console.log('page was told   :', [...new Set(view.page.seen.map((m: any) => m.type))].join(), '| last store message confirms rev', view.page.seen.filter((m: any) => m.type === 'rw:store').at(-1)?.entries.map((e: any) => e.rev));
await table.restart(); const again = await table.view(chat);
console.log('after a restart :', again.core.values()!['world.currencies']); console.log(host.logs.filter(l => /save/.test(l)).length, 'log lines like', host.logs.find(l => /save/.test(l))); process.exit(0);
