import { Table, world, change } from '/home/claude/radiance-within-lumiverse/tests/engine/harness';
const table = new Table(), { host } = table;
host.personas.set('rin', { id: 'rin', user: 'u1', name: 'Rin', is_default: false });
const x = host.newChat('u1', { metadata: { active_persona_id: 'persona-u1' } }), y = host.newChat('u1', { metadata: { active_persona_id: 'rin' } });
const a = await table.view(x);
await table.play(x, 'Hi', 'A.' + world('Loc: Gate'));
await change(a.client, host, v => { v['world.currencies'] = ['royal coin']; });
const log: string[] = []; a.client.onChange(w => { if (w === 'chat') log.push(`page A: workspace now of ${a.core.snapshot.context.userName}, currencies ${JSON.stringify(a.core.values()!['world.currencies'])}`); });
// Tab B opens chat Y; Lumiverse's ChatView saves Y's persona as the account's active one.
host.set('u1', 'activePersonaId', 'rin');
const b = await table.view(y); await host.settle(400);
log.push('--- A sends a reply request with its own persona, as its InputArea does');
host.say(x, 'Next'); await host.generate(x, 'normal', { personaId: 'persona-u1', text: 'B.' }); await host.settle(400);
host.emit('CHAT_CHANGED', { chatId: x }, 'u1'); await host.settle(500);
console.log(log.join('\n')); console.log('files', [...host.files.keys()].filter(f => f.includes('workspaces')));
process.exit(0);
