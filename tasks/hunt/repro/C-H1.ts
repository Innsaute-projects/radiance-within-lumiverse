// Another persona is chosen and a message sent within 0.3 s: the old text of that persona's own block stays in the history.
//   scripts/bun.sh tasks/hunt/repro/C-H1.ts        (no lab; in a lab: lab/hunt/c/persona.ts)
import { Table, change } from '../../../tests/engine/harness.ts';
const table = new Table(), { host } = table, chat = host.newChat();
host.personas.set('persona-bea', { id: 'persona-bea', user: 'u1', name: 'Bea', is_default: false, attached_world_book_id: null });
const view = await table.view(chat), choose = (id: string) => host.set('u1', 'activePersonaId', id);
await table.play(chat, 'I sit.', 'Clouds.'); // the first persona's workspace is saved, without the block
choose('persona-bea'); await host.settle(400);
await change(view.client, host, values => { values['blockStack.custom'] = [{ id: 'blk_1', label: 'Weather diary', tag: 'Weather_Diary', kind: 'fields', content: 'Sky: [value]' }]; values['blockStack.order'] = [...values['blockStack.order'], 'blk_1']; });
await table.play(chat, 'I look up.', 'Rain.\n\n<!--\n<Weather_Diary>\nSky: grey\n</Weather_Diary>\n-->');
const kept = async (ms: number) => {
  choose('persona-u1'); await host.settle(400); choose('persona-bea'); await host.settle(); if (ms) await host.settle(ms);
  const { prompt } = await host.generate(chat, 'normal', { dry: false, stopAfter: 1 }); await host.settle();
  return prompt.some(row => row.role === 'assistant' && row.content.includes('Weather_Diary'));
};
const [now, later] = [await kept(0), await kept(400)];
console.log(`The block's old text is in the history of a prompt right after the choice: ${now}; 0.4 s after it: ${later}`);
view.dispose(); process.exit(now ? 1 : 0);
