// Other persona's workspace in a branch, delete while a reply is settling, council cache.
import { Table, world, change } from '/home/claude/radiance-within-lumiverse/tests/engine/harness';
{ const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  await table.play(chat, 'One.', 'A.' + world('Loc: Gate')); 
  // The chat is deleted while its next reply is being taken in.
  host.say(chat, 'Two.'); await host.generate(chat, 'normal', { text: 'B.' + world('Loc: Hall'), meanwhile: () => {} }); host.deleteChat(chat);
  const scope = view.core.currentScope()!; const st = JSON.parse(view.core.storage.getItem(scope)!); st.values['world.currencies'] = ['late']; view.core.storage.setItem(scope, JSON.stringify(st));
  await host.settle(500);
  console.log('files left after the chat was deleted:', [...host.files.keys()].filter(f => f.includes(chat)), table.errors().slice(0,3)); }
{ // conflict from a second window while typing fast in the first
  const table = new Table(), { host } = table, chat = host.newChat(), a = await table.view(chat), b = await table.view(chat), scope = a.core.currentScope()!;
  const put = (v: any, c: string) => { const s = JSON.parse(v.core.storage.getItem(scope)!); s.values['world.currencies'] = [c]; v.core.storage.setItem(scope, JSON.stringify(s)); };
  put(a, '1'); await host.settle(); put(b, '2'); await host.settle(); put(a, '3'); put(a, '4'); await host.settle();
  console.log('last writer', a.core.values()!['world.currencies'], b.core.values()!['world.currencies'], 'conflicts', [a,b].map(v => v.page.seen.filter((m: any) => m.type === 'rw:store-conflict').length)); 
  // restart of the backend with writes on the way
  put(a, '5'); await table.restart(); await host.settle(100); a.page.lose?.(); a.page.reconnect?.(); await host.settle(200); put(a, '6'); await host.settle(200);
  const c = await table.view(chat); console.log('after restart', a.core.values()!['world.currencies'], c.core.values()!['world.currencies']); }
process.exit(0);
