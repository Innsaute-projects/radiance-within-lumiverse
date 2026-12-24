// The vault and a reply whose hidden blocks the player corrects while the edit box was opened before the split; and a stop.
import { Table, hidden, world } from '/home/claude/radiance-within-lumiverse/tests/engine/harness';
const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
const people = () => JSON.stringify(view.core.services.bonds.read()?.replies?.map?.((r: any) => r.key ?? r).length ?? null) + ' ' + (view.core.services.bonds.view?.()?.view?.people ?? []).map((p: any) => `${p.name} ${JSON.stringify(p.values ?? p.fields ?? '')}`).join();
const whole = `She smiles.${hidden(['Bonds_Update', 'Mira.Affection: +2 (kind)'], ['Inventory_Update', 'Gained: Copper coin x3 | Why: found'])}`;
const { messageId } = await table.play(chat, 'One.', whole);
const count = () => (view.core.snapshot.messages.at(-1)!.mes.match(/<Bonds_Update>/g) ?? []).length;
console.log('after the reply       : Bonds blocks read', count());
host.edit(messageId!, whole.replace('Copper coin x3', 'Copper coin x30').replace('+2 (kind)', '+1 (kind)')); await host.settle(400);
console.log('edit saved from a box opened before the split, one number corrected: Bonds blocks read', count());
process.exit(0);
