// The settings of Lumiverse that reshape a request, one at a time, over one made-up chat: what is left of our instruction and the clean history.
import { done, expected, hide, last, look, ok, outline, start, textOf } from './b-lib';
const [only, presetName] = process.argv.slice(2), hunt = await start(presetName || undefined), { lab } = hunt;
const SECRET = 'the steward poisoned the well';
const reply = (n: number) => `Reply ${n}: she turns a page and reads on, <b>slowly</b>.${hide({ World_Update: `Clock: 1${n % 10}:0${n % 6}\nLoc: Archive\nOffscreen: Tomas = mill, step ${n}`, ...(n === 1 ? { Notebook_Update: `Truth+: T1 ${SECRET}.\nHidden from: Kai`, Bonds_Update: 'Mira.Known: Affection 30, Trust 40 (old friends)' } : {}) })}`;
const rows: [boolean, string][] = [[false, 'Mira looks up.']];
for (let n = 1; n <= 12; n++) rows.push([true, `Say ${n}.`], [false, reply(n)]);
const chat = await hunt.chat(rows, 'B settings'); await hunt.open(chat);
await hunt.preset(() => {});
const set = (key: string, value: unknown) => lab.request('PUT', `/settings/${key}`, { value });
const metadata = (value: object) => lab.request('PATCH', `/chats/${chat}/metadata`, value);
const settle = () => hunt.until('the page is up to date', () => hunt.client.core!.snapshot.messages.length === 25 && !hunt.client.core!.snapshot.generating);
const completion = (change: object) => hunt.preset(preset => Object.assign(preset.prompts.completionSettings, change));
const advanced = (change: object) => hunt.preset(preset => Object.assign(preset.prompts.advancedSettings, change));
let show = !!only;
async function run(name: string, prepare: () => Promise<unknown>, undo: () => Promise<unknown>, how: Partial<Parameters<typeof look>[3]> & { type?: 'swipe' | 'continue' | 'impersonate'; body?: object; then?: (seen: Awaited<ReturnType<typeof look>>) => void } = {}) {
  if (only && only !== 'all' && !name.includes(only)) return;
  await prepare(); await Bun.sleep(400); await settle();
  const { type = 'swipe', body = {}, then, ...rest } = how;
  const told = type === 'impersonate' ? '' : await expected(hunt, type, 25);
  await lab.script([type === 'continue' ? ' And on.' : reply(12)]);
  const before = (await lab.requests()).length;
  const turn = type === 'swipe' ? await lab.swipe({ chatId: chat, body: body as any }) : type === 'continue' ? await lab.continue({ chatId: chat, body: body as any }) : await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', impersonate_draft: true, ...body } });
  if ((await lab.requests()).length === before) { ok(false, `${name}: a request`, turn.error); await undo(); return; }
  const seen = await look(hunt, name, await last(lab), { told, secrets: [SECRET], after: type === 'impersonate' ? undefined : 'Say 12.', ...(type === 'continue' ? { continued: 'Reply 12:' } : {}), ...rest });
  if (show) console.log('    ' + outline(seen.messages));
  then?.(seen);
  await undo(); await settle();
}
const nothing = async () => {};
await run('plain', nothing, nothing);
await run('no system prompt', () => completion({ useSystemPrompt: false }), () => completion({ useSystemPrompt: true }), { role: 'user' });
await run('squash', () => completion({ squashSystemMessages: true }), () => completion({ squashSystemMessages: false }));
await run('names 1', () => completion({ namesBehavior: 1 }), () => completion({ namesBehavior: 0 }));
await run('names 2', () => completion({ namesBehavior: 2 }), () => completion({ namesBehavior: 0 }));
await run('names 2 without system', () => completion({ namesBehavior: 2, useSystemPrompt: false }), () => completion({ namesBehavior: 0, useSystemPrompt: true }), { role: 'user' });
await run('prefill', () => completion({ assistantPrefill: 'Well,' }), () => completion({ assistantPrefill: '' }));
await run('continue prefill', () => completion({ continuePrefill: true }), () => completion({ continuePrefill: false }), { type: 'continue' });
await run('start reply with', () => set('promptBias', 'So '), () => set('promptBias', ''));
await run('context 24000', () => hunt.preset(preset => Object.assign(preset.parameters.samplerOverrides, { contextSize: 24000, maxTokens: 500 })), () => hunt.preset(preset => Object.assign(preset.parameters.samplerOverrides, { contextSize: null, maxTokens: null })));
await run('html filter', () => set('contextFilters', { htmlTags: { enabled: true, keepDepth: 3 }, detailsBlocks: { enabled: false }, loomItems: { enabled: false } }), () => set('contextFilters', { htmlTags: { enabled: false } }), { then: ({ texts }) => { const left = texts.filter(text => /^Reply/.test(text) && /<!--|-->/.test(text)); ok(!left.length, 'html filter: no comment marks left in the history', `${left.length} replies, such as ${JSON.stringify(left[0])}`); } });
await run('no reasoning kept', () => set('reasoningSettings', { prefix: '<think>\n', suffix: '\n</think>', autoParse: true, keepInHistory: 0 }), () => set('reasoningSettings', { prefix: '<think>\n', suffix: '\n</think>', autoParse: true, keepInHistory: -1 }));
await run("author's note at 0", () => metadata({ authors_note: { content: 'NOTE-ZERO', depth: 0, position: 0, role: 'system' } }), () => metadata({ authors_note: null }), { then: ({ texts }) => ok(texts.some(text => text.includes('NOTE-ZERO')), 'the note is there') });
await run("author's note at 1", () => metadata({ authors_note: { content: 'NOTE-ONE', depth: 1, position: 0, role: 'system' } }), () => metadata({ authors_note: null }), { then: ({ texts }) => ok(texts.some(text => text.includes('NOTE-ONE')), 'the note is there') });
await run('regenerate with a wish', nothing, nothing, { body: { regen_feedback: 'WISH shorter', regen_feedback_position: 'user' }, then: ({ texts }) => ok(texts.some(text => text.includes('WISH')), 'the wish is there') });
await run('a system wish', nothing, nothing, { body: { regen_feedback: 'WISH shorter', regen_feedback_position: 'system' } });
await run('history limit', () => set('summarization', { messageLimitEnabled: true, messageLimitCount: 4 }), () => set('summarization', { messageLimitEnabled: false, messageLimitCount: 0 }));
for (const mode of ['merge', 'semi', 'strict', 'single']) await run(`post-processing ${mode}`, () => set('promptPostProcessing', mode), () => set('promptPostProcessing', ''), { preset: false, then: ({ texts }) => {
  const all = texts.join('\n'); ok((all.match(/<Author_Notebook>/g) ?? []).length === 1, `${mode}: one instruction`); ok(!/Tomas = mill, step (?!11)/.test(all), `${mode}: no old block`);
} });
await run('one user message', () => advanced({ collapseMessages: true }), () => advanced({ collapseMessages: false }), { preset: false, then: ({ texts }) => ok(texts.length === 1 && (texts[0]!.match(/<Author_Notebook>/g) ?? []).length === 1 && !/Tomas = mill, step (?!11)/.test(texts[0]!), 'collapsed: one instruction, clean history') });
await run('impersonate, one user message', () => advanced({ collapseMessages: true }), () => advanced({ collapseMessages: false }), { type: 'impersonate', preset: false });
done(lab);
