import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
import { $ } from 'bun';
const lab = await connectLab(); const all = (await lab.request('GET', '/chats?limit=500')) as any; const mine = (all.data ?? all).filter((c: any) => /^Review /.test(c.name));
const files = async () => (await $`find /home/claude/lab/data -path '*radiance_within*' -name '*.json'`.nothrow().text()).split('\n').filter(f => /workspaces|receipts/.test(f));
const before = await files(), withFile = mine.filter((c: any) => before.some(f => f.includes(c.id))); console.log('my chats', mine.length, 'with a saved workspace', withFile.length, 'workspace files in all', before.length);
for (const c of mine) await lab.deleteChat(c.id); await lab.settle(800);
const after = await files(); console.log('files left of my chats', after.filter(f => mine.some((c: any) => f.includes(c.id))).length, 'files of other chats kept', after.length === before.length - before.filter(f => mine.some((c: any) => f.includes(c.id))).length);
process.exit(0);
