// Which preset and which switches count: a profile bound to a chat, a preset that is not ours, two chats at once, a picture sent last.
import { URL_BASE } from '../config';
import { done, expected, hide, last, look, ok, start, textOf } from './b-lib';
const hunt = await start(), { lab } = hunt, S = 'the steward poisoned the well';
const reply = (n: number) => `Reply ${n}.${hide({ World_Update: `Clock: 1${n}:00\nLoc: Place ${n}`, ...(n === 1 ? { Notebook_Update: `Truth+: T1 ${S}.\nHidden from: Kai` } : {}) })}`;
const make = (name: string) => hunt.chat([[false, 'Mira looks up.'], ...[1, 2].flatMap(n => [[true, `Say ${n}.`], [false, reply(n)]] as [boolean, string][])], name);
const generate = async (chat: string, body: object = {}) => { await lab.script(['She nods.']); await lab.generate({ chatId: chat, body: { generation_type: 'swipe', ...body } as any }); return last(lab); };
const chat = await make('B profile'); await hunt.open(chat);
const COLORS = 'radiance-within-holo-dialogueColor', OFF = 'radiance-within-holo-finalChecks', states = { [COLORS]: true, [OFF]: false };
await lab.request('PUT', `/preset-profiles/chat/${chat}`, { preset_id: hunt.presetId, block_states: states }); await Bun.sleep(800);
let told = await expected(hunt, 'swipe', 5), request = await generate(chat);
const sections = (await lab.request<any>('GET', `/presets/${hunt.presetId}`)).prompt_order, has = (id: string) => { const words = sections.find((block: any) => block.id === id).content.trim().slice(0, 60).split('{{')[0]; return request.body.messages.some(row => textOf(row).includes(words)); };
await look(hunt, 'a profile', request, { told, preset: false, secrets: [S], after: 'Say 2.' }); console.log(`  colors on: ${has(COLORS)}, final checks on: ${has(OFF)}`); ok(has(COLORS) && !has(OFF), 'the switches of the profile count');
await lab.request('DELETE', `/preset-profiles/chat/${chat}`); await Bun.sleep(500);
// A preset that is not ours, chosen by a binding of the chat only.
const ours = await lab.request<any>('GET', `/presets/${hunt.presetId}`), other = await lab.request<any>('POST', '/presets', { name: 'B plain', provider: 'loom', parameters: ours.parameters, prompts: ours.prompts, metadata: {}, prompt_order: ours.prompt_order.filter((block: any) => block.marker) });
await lab.request('PUT', `/preset-profiles/chat/${chat}`, { preset_id: other.id, block_states: {} }); await Bun.sleep(800);
request = await generate(chat); let texts = request.body.messages.map(textOf); ok(!texts.some(text => /<Author_Notebook>/.test(text)), 'another preset: no instruction'); console.log(`  another preset: hidden blocks in ${texts.filter(text => /<World_Update>/.test(text)).length} messages of the story request (as upstream)`);
request = await generate(chat, { generation_type: 'impersonate', impersonate_draft: true }); ok(!request.body.messages.some(row => textOf(row).includes(S)), 'another preset, Impersonate: no secret');
await lab.request('DELETE', `/preset-profiles/chat/${chat}`); await lab.request('DELETE', `/presets/${other.id}`); await Bun.sleep(800);
told = await expected(hunt, 'swipe', 5); await look(hunt, 'back on ours', await generate(chat), { told, secrets: [S], after: 'Say 2.' });
// Two chats at once: each is told its own story.
const one = await make('B one'), two = await hunt.chat([[false, 'Mira looks up.'], [true, 'Other 1.'], [false, `Else.${hide({ World_Update: 'Clock: 20:00\nLoc: Harbour' })}`]], 'B two');
await lab.addUserMessage('First.', one); await lab.addUserMessage('Second.', two); await lab.script(['A.', 'B.']); const before = (await lab.requests()).length;
const turns = await Promise.all([lab.generate({ chatId: one, wait: false }), lab.generate({ chatId: two, wait: false })]); await Promise.all([lab.finish(turns[0]!, one), lab.finish(turns[1]!, two)]);
for (const { body } of (await lab.requests()).slice(before)) { const all = body.messages.map(textOf), mine = all.find(text => text.startsWith('<Player_Abilities>'))!, first = all.includes('First.'); ok(first ? /Place 2/.test(mine) && !/Harbour/.test(mine) : /Harbour/.test(mine) && !/Place \d/.test(mine), `two at once: ${first ? 'the first' : 'the second'} is told its own story`); ok(first !== all.includes('Second.'), 'and has its own history'); }
// A picture sent last.
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0)), form = new FormData(); form.append('image', new File([png], 'dot.png', { type: 'image/png' }));
const image = await (await fetch(`${URL_BASE}/api/v1/images`, { method: 'POST', headers: { cookie: lab.cookie, origin: URL_BASE }, body: form })).json() as { id: string };
await hunt.open(chat); await lab.request('POST', `/chats/${chat}/messages`, { is_user: true, name: 'Kai', content: 'Look here.', extra: { attachments: [{ type: 'image', image_id: image.id, mime_type: 'image/png' }] } }); await Bun.sleep(600);
told = await expected(hunt, 'normal', 6, { unseen: true }); const seen = await look(hunt, 'a picture sent last', await generate(chat, { generation_type: 'normal' }), { told, secrets: [S], after: 'Look here.' }); ok(Array.isArray(seen.messages[seen.at - 1]?.content), 'with its picture');
done(lab);
