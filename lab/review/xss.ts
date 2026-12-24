import { Table, change, hidden } from '/home/claude/radiance-within-lumiverse/tests/engine/harness';
import { renderWorldCard, TAB_PAGES } from '/home/claude/radiance-within-lumiverse/upstream/host-world-card.js';
import { renderCharacterState } from '/home/claude/radiance-within-lumiverse/upstream/ui/live-panels.js';
import { createReaders } from '/home/claude/radiance-within-lumiverse/src/frontend/inchat/readers';
import { bondsHere, thinkerMoods } from '/home/claude/radiance-within-lumiverse/upstream/host-world-card.js';
const P = `Zed<xss-a onxss=1>`, Q = `v" onxss="1`, R = `v' onxss='1`, S='&lt;xss-a&gt;', T = `</div><xss-b>`;
const table = new Table(), { host } = table;
host.characters.get('mira').name = P; host.personas.get('persona-u1').name = P;
const chat = host.newChat(); const view = await table.view(chat);
let hits: string[] = [], seen = 0, reached = 0;
function scan(where: string, html: string) { seen++; if (html.includes('onxss') || html.includes('xss-')) reached++;
  new HTMLRewriter().on('*', { element(e) { if (/^xss/.test(e.tagName)) hits.push(where+' element '+e.tagName); for (const [n,v] of e.attributes) { if (/onxss/.test(n)) hits.push(where+' attr on '+e.tagName+' '+n); if (/^(href|src|xlink:href|style)$/.test(n) && /xss|javascript/i.test(v)) hits.push(`${where} ${n}=${v.slice(0,80)}`);} } }).transform(new Response(html)).text(); }
const tabs = Object.keys(TAB_PAGES); console.log(tabs.join());
await change(view.client, host, v => { v['blockStack.order'] = ['world','inventory','quests','body','bonds','chatter']; });
const readers = createReaders(view.client);
for (const x of [P,Q,R,S,T,`v" style="background:url(javascript:xss)`,'`xss`']) {
  await table.play(chat, x, `He nods ${x}.${hidden(
   ['World_Update', `Loc: ${x}, Harrow (${x})\nClock: 21:15\nDate: ${x}\nWx: ${x}\nSeason: ${x}\n${x}.Mood: ${x}\n${x}.Outfit: ${x}\n${x}.Present: yes\n${x}.Doing: ${x}\nMira.Mood: ${x}\nMira.Outfit: ${x}\nOffscreen: ${x} = ${x}, ${x}\nNearby: ${x}\nEvent: ${x}\nFact: ${x}`],
   ['Inventory_Update', `Gained: ${x} | Why: ${x}\nItem+: ${x} (${x})\nWealth: 3 ${x}`], ['Bonds_Update', `${x}.Affection: +2 (${x})\nMira.Known: Affection 38, Trust 52 (${x})\nMira.Trust: +1 (${x})`],
   ['Abilities_Update', `Used: ${x} | Why: ${x}\nLearned: ${x} | Why: ${x}`], ['Seeds_Update', `Planted: ${x} | When: ${x}`], ['Body_Update', `Left hand: ${x}\n${x}: ${x}`], ['Quests_Update', `Offered: ${x} | Goal: ${x} 0/1`],
   ['Fame_Update', `Deed: ${x} | Among: ${x}`], ['Rivals_Update', `${x}.New: ${x} | Cause: ${x} | Tie: ${x} | Said: ${x}`], ['Family_Update', `Family: ${x} | ${x} of ${x}`], ['Relations_Update', `New: ${x} & Mira | Tie: ${x}`],
   ['Notebook_Update', `Clue T1: ${x}\nTruth+: T1 ${x}`], ['Colors_Update', `${x} = ${x}\nMira = #5fa8ff`], ['NPC_Inner_Chatter', `Mira: ${x}\n${x}: ${x}`])}`);
  for (const tab of tabs) for (const folds of [{}, { characters: true, people: true }]) {
    let values = readers.values(); for (const p of [readers.body(), readers.quests()]) if (p && values) values = { ...values, ...p };
    const data = readers.world();
    scan(`${tab} with ${x}`, String(renderWorldCard(data ? { ...data, active: true, presetName: x } : null, { tab, scene: readers.scene(), values, megumin: false, folds, layout: tab==='layout'?readers.layout():null, abilities: readers.abilities() })));
  }
  const { scene, bonds, worldState } = view.core.services, msgs = view.core.getContext().chat, bar = scene.bar(), hist = bonds.history();
  msgs.forEach((m: any, i: number) => { if (m.is_user) return; const thoughts = (bar?.thoughts?.(m) ?? []), people = hist.at(i) ?? [], facts = worldState.at(i), split = bondsHere({ view: { people } }, facts);
    scan('bar '+x, renderCharacterState({ thoughts, moods: thinkerMoods(thoughts.map((t: any)=>t.name), facts), bondsAll: true, bonds: { ...split, people, fields: hist.fields, at: i+1 } })); });
}
await new Promise(r=>setTimeout(r,200));
console.log({ rendered: seen, withPayloadText: reached, hits: [...new Set(hits)].slice(0,30) }); console.log(table.errors().slice(0,5)); process.exit(0);
