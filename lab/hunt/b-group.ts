// A group of three: every kind of request, each told for the member whose turn it is.
import { done, expected, hide, last, look, ok, start, textOf } from './b-lib';
const hunt = await start(process.argv[2]), { lab } = hunt, S = 'the steward poisoned the well';
const card = async (name: string) => (await lab.request<any>('POST', '/characters', { name, description: `${name} belongs to the archive.`, first_mes: `${name} looks up.` })).id as string;
const mira = await card('Mira'), bram = await card('Bram'), sefa = await card('Sefa');
const chat = (await lab.request<any>('POST', '/chats/group', { character_ids: [mira, bram, sefa], name: 'B group' })).id as string;
await hunt.open(chat);
await hunt.values(values => { values['blockStack.custom'] = [{ id: 'blk_1', label: 'Turn', tag: 'Turn_Log', kind: 'text', desc: 'Whose turn: {{char}}. All: {{group}}', content: '', visibility: 'open' }]; values['blockStack.order'] = ['world', 'inventory', 'bonds', 'blk_1']; });
const settle = async () => { const messages = await lab.messages(chat); await hunt.until('up to date', () => { const have = hunt.client.core!.snapshot.messages; return !hunt.client.core!.snapshot.generating && have.length === messages.length && have.every((row: any, at: number) => row.mes === messages[at]!.content); }); return messages; };
const turn = async (what: string, who: string, name: string, reply: string, says?: string) => {
  if (says) await lab.addUserMessage(says, chat); const stored = await settle(), told = await expected(hunt, 'normal', stored.length, { speaker: who });
  await lab.script([reply]); await lab.generate({ chatId: chat, body: { target_character_id: who } }); const seen = await look(hunt, what, await last(lab), { told, secrets: [S], char: name });
  ok(told.includes(`Whose turn: ${name}.`), `${what}: the core speaks of ${name}`); await settle(); return seen;
};
await turn('Bram answers', bram, 'Bram', `Bram nods.${hide({ World_Update: 'Clock: 10:10\nLoc: Archive\nBram.Mood: Calm', Notebook_Update: `Truth+: T1 ${S}.\nHidden from: Kai`, Bonds_Update: 'Bram.Known: Affection 10, Trust 20 (met)', Turn_Log: 'one' })}`, 'Who is here?');
await turn('Sefa after him', sefa, 'Sefa', `Sefa laughs.${hide({ World_Update: 'Clock: 10:12\nSefa.Mood: Amused', Turn_Log: 'two' })}`);
await turn('Mira, on a new message', mira, 'Mira', `Mira sighs.${hide({ World_Update: 'Clock: 10:15', Turn_Log: 'three' })}`, 'And you?');
await turn('Bram again', bram, 'Bram', `Bram shrugs.${hide({ World_Update: 'Clock: 10:20', Turn_Log: 'four' })}`);
for (const [type, run] of [['swipe', () => lab.swipe({ chatId: chat })], ['regenerate', () => lab.regenerate({ chatId: chat })], ['continue', () => lab.continue({ chatId: chat })]] as const) {
  const stored = await settle(), told = await expected(hunt, type, stored.length, { speaker: bram }); await lab.script([type === 'continue' ? ' Again.' : `Bram shrugs.${hide({ World_Update: 'Clock: 10:21' })}`]); await run();
  await look(hunt, `Bram, ${type}`, await last(lab), { told, secrets: [S], char: 'Bram', ...(type === 'continue' ? { continued: 'Bram shrugs.' } : {}) });
}
await settle(); await lab.script(['I look.']); await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', impersonate_draft: true } }); await look(hunt, 'impersonate', await last(lab), { told: '', preset: false, secrets: [S] });
const stored = await settle();
for (const [who, name] of [[sefa, 'Sefa'], [mira, 'Mira']] as const) {
  const { messages } = await hunt.dryRun(chat, { target_character_id: who }), told = await expected(hunt, 'normal', stored.length, { speaker: who }), ours = messages.map(textOf).find((text: string) => /<Turn_Log>/.test(text) && /<Author_Notebook>/.test(text)) ?? '';
  console.log(`preview for ${name}: the same as expected ${ours === told}; it speaks of ${ours.match(/Whose turn: (\w*)/)?.[1]}`);
}
await hunt.values(values => { values['blockStack.custom'] = []; values['blockStack.order'] = ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter']; });
done(lab);
