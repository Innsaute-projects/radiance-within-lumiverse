// Odd messages in the history: what is left of each in a request, beside what upstream's own filter leaves of the stored text.
import { URL_BASE } from '../config';
import { strip } from '../../src/backend/prompt';
import { done, expected, hide, last, look, ok, outline, start, textOf } from './b-lib';
const hunt = await start(process.argv[2]), { lab } = hunt;
const W = (n: number) => `<World_Update>\nClock: 1${n % 10}:30\nOffscreen: Tomas = place ${n}\n</World_Update>`, S = 'SECRETWELL';
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
const form = new FormData(); form.append('image', new File([png], 'dot.png', { type: 'image/png' }));
const image = await (await fetch(`${URL_BASE}/api/v1/images`, { method: 'POST', headers: { cookie: lab.cookie, origin: URL_BASE }, body: form })).json() as { id: string };
const picture = { attachments: [{ type: 'image', image_id: image.id, mime_type: 'image/png', original_filename: 'dot.png' }] };
const odd: Record<string, string> = {
  plain: `ODD.${hide({ World_Update: 'Clock: 10:30' })}`,
  'never closed comment': `ODD.\n\n<!--\n${W(1)}`,
  'never closed tag': `ODD.\n\n<!--\n<World_Update>\nClock: 11:30\n-->`,
  'never closed at all, secret': `ODD.\n\n<!--\n<Notebook_Update>\nTruth+: T1 ${S}1.\nHidden from: Kai`,
  'one closed, a secret one not': `ODD.\n\n<!--\n${W(2)}\n<Notebook_Update>\nTruth+: T1 ${S}2.\n-->`,
  doubled: `ODD.\n\n<!--\n${W(3)}\n-->\n<!--\n${W(3)}\n-->`,
  'in a code fence': `ODD.\n\n\`\`\`html\n<!--\n${W(4)}\n-->\n\`\`\``,
  crlf: `ODD.${hide({ World_Update: 'Clock: 12:30', Bonds_Update: 'Mira.Trust: +1 (word)' })}`.replace(/\n/g, '\r\n'),
  'in the middle': `ODD.\n\n<!--\n${W(5)}\n-->\n\nAnd on she reads.`,
  'bare at the end': `ODD.\n\n${W(6)}`,
  'bare with an open font tag': `ODD. <font color="#fff">"Yes," she says.\n\n${W(7)}`,
  'in an envelope': `ODD.\n\n<Blocks>\n${W(8)}\n</Blocks>`,
  'small letters': `ODD.\n\n<!--\n${W(9).toLowerCase()}\n-->`,
  'with macros': `ODD {{user}} and {{char}}.\n\n<!--\n<World_Update>\nMira.Mood: {{random::calm::calm}}\nClock: 13:30\n</World_Update>\n-->`,
  'an open macro': `ODD {{ and on.\n\n<!--\n${W(1)}\n-->`,
  'only a block': `<!--\n${W(2)}\n-->`,
  'text behind a block of a panel': `ODD.\n\n<!--\n${W(3)}\n<NPC_Inner_Chatter>\n- Mira: ${S}3\n</NPC_Inner_Chatter>\n-->`,
  'thinking first': `<think>\nI will write <World_Update> soon.\n</think>\nODD.\n\n<!--\n${W(4)}\n-->`,
  'very long': `ODD. ${'She reads on. '.repeat(8000)}\n\n<!--\n${W(5)}\n-->`,
};
const rows: any[] = [[false, 'Mira looks up.']], names = Object.keys(odd);
for (const [at, name] of names.entries()) rows.push([true, `Say ${at}.`], [false, odd[name]!.replace('ODD', `Odd ${at}`)]);
rows.push({ is_user: true, content: 'Say hidden.', extra: { hidden: true } }, { is_user: false, content: `HIDDENREPLY.${hide({ World_Update: 'Clock: 23:59' })}`, extra: { hidden: true } });
rows.push({ is_user: false, name: 'System', content: `A note.${hide({ World_Update: 'Clock: 22:22' })}`, extra: { spindle_role: 'system' } });
rows.push({ is_user: true, content: 'Look at this.', extra: picture }, { is_user: false, content: `A dot.${hide({ World_Update: 'Clock: 14:30\nOffscreen: Tomas = place P' })}`, extra: picture });
rows.push({ is_user: true, content: '', extra: picture }, { is_user: false, content: hide({ World_Update: 'Clock: 14:31' }).trim(), extra: picture });
rows.push([true, 'And then?'], [false, `She nods.${hide({ World_Update: 'Clock: 14:40' })}`], [true, 'I wait.']);
const chat = await hunt.chat(rows, 'B odd'); await hunt.open(chat);
const stored = await lab.messages(chat);
let told = await expected(hunt, 'normal', stored.length);
await lab.script(['She waits.']); await lab.generate({ chatId: chat });
const { messages, texts } = await look(hunt, 'odd messages', await last(lab), { told, after: 'I wait.', user: 'Kai', char: 'Mira' });
const squeeze = (text: string) => text.replace(/\r/g, '').replace(/\{\{user\}\}/g, 'Kai').replace(/\{\{char\}\}/g, 'Mira').replace(/\s+/g, ' ').trim();
for (const [at, name] of names.entries()) {
  const mine = odd[name]!.replace('ODD', `Odd ${at}`), left = strip(mine, []), sent = texts.slice(texts.findIndex(text => text === `Say ${at}.`) + 1)[0] ?? '';
  if (name === 'only a block') { ok(left === '' && !/Tomas/.test(sent), `${name}: gone`, JSON.stringify(sent.slice(0, 80))); continue; }
  ok(squeeze(left) === squeeze(sent), `${name}: as upstream leaves it`, `upstream ${JSON.stringify(left.slice(0, 160))}, sent ${JSON.stringify(sent.slice(0, 160))}`);
  if (/<World_Update>|<Notebook/i.test(left)) console.log(`  upstream itself leaves a block: ${name}`);
}
ok(!texts.some(text => /HIDDENREPLY|Say hidden/.test(text)), 'hidden messages are not sent'); ok(!/23:59/.test(told), 'nor told');
const note = messages.find(row => /A note/.test(textOf(row))); console.log('  the note:', note?.role, JSON.stringify(note && textOf(note)));
for (const row of messages.filter(row => Array.isArray(row.content))) console.log('  parts:', row.role, JSON.stringify((row.content as any[]).map(part => part.type === 'text' ? part.text : part.type)));
// Impersonate over the same chat: no secret may be left where nothing explains the block.
await lab.script(['I look.']); await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', impersonate_draft: true } });
const other = (await last(lab)).body.messages.map(textOf), leak = names.filter((_, at) => other.some(text => text.startsWith(`Odd ${at}`) && text.includes(S)));
ok(!leak.length, 'impersonate: no secret', leak.join(', '));
done(lab);
