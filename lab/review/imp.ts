import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
const lab = await connectLab(); const chat = await lab.newChat('Review impersonate');
await lab.addUserMessage('I sit down.', chat);
// As an imported SillyTavern chat holds it, and as any reply does with the vault switched off.
await lab.request('POST', `/chats/${chat}/messages`, { is_user: false, name: 'Mira', content: 'She smiles.\n\n<!--\n<Notebook_Update>\nTruth+: T1 Tomas sold the route to the bandits.\nHidden from: Kai\n</Notebook_Update>\n-->' });
const text = async () => (await lab.lastRequest()).body.messages.map((m: any) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
const history = (t: string) => /<Notebook_Update>\nTruth\+: T1 Tomas sold the route/.test(t);
await lab.script(['I look at Tomas.', 'She nods.']);
await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', impersonate_draft: true } });
console.log('impersonate: raw hidden block in the request:', history(await text()));
await lab.send('Next.', { chatId: chat });
console.log('story reply: raw hidden block in the request:', history(await text()));
process.exit(0);
