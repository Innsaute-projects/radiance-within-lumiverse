// B-H5: in a group, Lumiverse's prompt preview for one member shows the instruction as it would be for the member who spoke last.
//   LAB_NAME=hunt-b LAB_PORT=7890 LAB_FAKE_PORT=7891 scripts/bun.sh tasks/hunt/repro/B-H5.ts
import { start, textOf } from '../../../lab/hunt/b-lib';
const hunt = await start(), { lab } = hunt, card = async (name: string) => (await lab.request<any>('POST', '/characters', { name, description: `${name}.`, first_mes: `${name} looks up.` })).id as string;
const mira = await card('Mira'), bram = await card('Bram'), chat = (await lab.request<any>('POST', '/chats/group', { character_ids: [mira, bram], name: 'B-H5' })).id as string;
await hunt.open(chat); await hunt.values(values => { values['blockStack.custom'] = [{ id: 'blk_1', label: 'Turn', tag: 'Turn_Log', kind: 'text', desc: 'Whose turn: {{char}}.', content: '', visibility: 'open' }]; values['blockStack.order'] = ['world', 'blk_1']; });
await lab.script(['Bram nods.']); await lab.addUserMessage('Who is here?', chat); await lab.generate({ chatId: chat, body: { target_character_id: bram } });
const whose = (messages: any[]) => messages.map(textOf).join('\n').match(/Whose turn: (\w*)/)?.[1], preview = whose((await hunt.dryRun(chat, { target_character_id: mira })).messages);
await lab.script(['Mira nods.']); await lab.generate({ chatId: chat, body: { target_character_id: mira } }); const real = whose((await lab.lastRequest()).body.messages);
await hunt.values(values => { values['blockStack.custom'] = []; values['blockStack.order'] = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter']; }); await lab.deleteChat(chat);
console.log(`Mira's turn: the preview speaks of ${preview}, the request itself of ${real}.`);
lab.close(); process.exit(preview === 'Mira' ? 0 : 1);
