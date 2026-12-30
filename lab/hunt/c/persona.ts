// Another persona is chosen and a message sent right after. Its workspace has a custom block of its own: is that block's
// old text taken out of the history of the first prompt?   scripts/bun.sh lab/hunt/c/persona.ts [ms, ...]
import { start, told, change, until, expected, firstDifference } from '../c-kit.ts';
const waits = process.argv.slice(2).map(Number), { lab, chatId, page } = await start('Persona');
const kai = lab.seed.personaId, bea = (await lab.request('POST', '/personas', { name: 'Bea', description: 'A clerk.' })).id;
const select = (id: string) => lab.request('PUT', '/settings/activePersonaId', { value: id });
const there = (id: string) => until('the persona is there', () => page.client.core?.snapshot.context.personaId === id && page.client.core.workspaceScope());
// Kai's workspace of this chat has been saved, so that it does not start from Bea's choices.
await lab.script(['Clouds.']); await lab.send('I sit.', { chatId });
await select(bea); await there(bea);
change(page, values => { values['blockStack.custom'] = [{ id: 'blk_1', label: 'Weather diary', tag: 'Weather_Diary', kind: 'fields', content: 'Sky: [value]', desc: '', visibility: 'open' }]; values['blockStack.order'] = [...values['blockStack.order'], 'blk_1']; });
await until('saved', () => !page.client.waiting());
const text = (n: number) => `Rain ${n}.\n\n<!--\n<Weather_Diary>\nSky: grey ${n}\n</Weather_Diary>\n-->`;
await lab.script([text(1)]);
await lab.send('I look up.', { chatId, body: { persona_id: bea } });
for (const ms of waits.length ? waits : [0, 0, 0, 100, 200, 300, 400, 600]) {
  await select(kai); await there(kai); await Bun.sleep(500);
  await select(bea); await Bun.sleep(ms);
  await lab.script(['Dry.']);
  const { message } = await lab.send('I look again.', { chatId, body: { persona_id: bea } }), request = await lab.lastRequest();
  const history = request.body.messages.filter(row => row.role === 'assistant').map(row => String(row.content)).join('\n');
  console.log(`${ms} ms after the choice: the old block is ${/Weather_Diary/.test(history) ? 'STILL IN the history' : 'out of the history'}; the instruction asks for it: ${/<Weather_Diary>/.test(told(request))}`);
  await lab.deleteMessage(message!.id, chatId);
}
await select(kai); page.close(); lab.close(); process.exit();
