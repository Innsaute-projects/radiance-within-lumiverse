// A workspace as large as upstream allows, saved and read back in a second page.
import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
import { openPage } from '/home/claude/radiance-within-lumiverse/lab/page.ts';
const lab = await connectLab(), chat = await lab.newChat('Review big workspace'); let most = 0, sets = 0, closes = 0;
const options = { heard: (_: string, n: number) => { most = Math.max(most, n); }, said: (type: string, n: number) => { most = Math.max(most, n); if (type === 'rw:part') sets++; }, closed: () => { closes++; } };
const page = await openPage(lab, chat, options); await Bun.sleep(800);
const core = page.client.core!, scope = core.workspaceScope()!, state = JSON.parse(core.storage.getItem(scope)!); state.values['world.notes'] = '';
state.values['world.notes'] = '夜"\n'.repeat(Math.floor((4_000_000 - JSON.stringify(state).length) / 5)); const text = JSON.stringify(state), t = Date.now();
let done = 0; page.client.onBackendMessage(m => { if (m.type === 'rw:store' && m.origin === page.client.clientId && !done) done = Date.now() - t; });
core.storage.setItem(scope, text); await Bun.sleep(5000); const after = sets; await Bun.sleep(3000);
const other = await openPage(lab, chat, options); await Bun.sleep(3000);
console.log({ characters: text.length, bytes: Buffer.byteLength(text), confirmedAfterMs: done, biggestMessage: most, partsSent: after, sentAgainLater: sets - after, closes, sameInASecondPage: other.client.core!.storage.getItem(scope) === text, unsaved: page.client.core!.snapshot.unsaved });
page.close(); other.close(); await lab.deleteChat(chat); process.exit(0);
