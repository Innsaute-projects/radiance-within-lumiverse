import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
const lab = await connectLab();
for (const [name, text] of [['no hidden blocks', 'Plain reply.'], ['with hidden blocks', 'Tracked reply.\n\n<!--\n<World_Update>\nClock: 10:10\n</World_Update>\n-->']]) {
  const chat = await lab.newChat('Review council ' + name); await lab.script([text!]);
  await lab.addUserMessage('Go.', chat);
  await lab.request('PATCH', `/chats/${chat}/metadata`, { last_council_results: { marker: 1 } });
  const turn = await lab.generate({ chatId: chat }); await lab.settle(500);
  const c = await lab.request('GET', `/chats/${chat}`); console.log(name, '=> stored:', JSON.stringify(turn.message!.content), '| council results still cached:', c.metadata.last_council_results !== undefined);
}
process.exit(0);
