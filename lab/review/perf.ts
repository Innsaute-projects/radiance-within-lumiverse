import { Table, hidden } from '/home/claude/radiance-within-lumiverse/tests/engine/harness';
const N = Number(process.argv[2] ?? 1000);
const table = new Table(), { host } = table, chat = host.newChat();
const prose = ('Mira looks at the rain and says nothing for a long while. "You came back," she tells you. ' ).repeat(28);
for (let i = 0; i < N/2; i++) {
  host.say(chat, 'I nod and walk on. ' + i);
  host.later(20);
  host.create(chat, { is_user:false, name:'Mira', content: prose + i + hidden(['World_Update', `Loc: Place ${i%30}, Harrow (room ${i})\nClock: ${String(i%24).padStart(2,'0')}:15\nWx: Rain\nMira.Mood: ${['glad','sad','calm'][i%3]}\nMira.Outfit: Green dress ${i%7}\nOffscreen: Tomas = stable, hiding letter ${i}`], ['Inventory_Update', `Gained: Coin ${i} | Why: found`], ['Bonds_Update','Mira.Affection: +1 (kind)'], ['Notebook_Update', `Clue T${i}: a boot print ${i}`], ['NPC_Inner_Chatter','Mira: They are late again.']), extra: {} });
}
await host.settle();
let bytes = 0;
const t0 = performance.now();
const view = await table.view(chat);
const t1 = performance.now();
bytes = JSON.stringify(view.page.seen.find((m: any) => m.type==='rw:snapshot')).length;
console.log({ N, openMs: Math.round(t1-t0), snapshotBytes: bytes });
host.say(chat,'Next'); await host.settle();
let max = 0, last = performance.now(); const tick = setInterval(()=>{ const n = performance.now(); max = Math.max(max, n-last-5); last = n; }, 5);
for (let k=0;k<3;k++){ const t = performance.now(); await host.generate(chat,'normal',{ text: 'Ok.'+hidden(['World_Update','Clock: 10:00']) }); const g = performance.now(); await host.settle(); console.log('generate', Math.round(g-t), 'settled', Math.round(performance.now()-t), 'longest block', Math.round(max)); max=0; host.say(chat,'Next'); }
clearInterval(tick);
const s = view.core.services; let t = performance.now();
s.worldState.view(); console.log('view world', Math.round(performance.now()-t)); t=performance.now();
s.bonds.history?.(); console.log('bonds history', Math.round(performance.now()-t));
console.log(table.errors().slice(0,3));
process.exit(0);
