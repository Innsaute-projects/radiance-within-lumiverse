// Plays one fixed story through the backend and a page, and gives everything others rely on: the prompts, the
// messages between backend and page, what is saved, the notices and the converted presets.
// tests/contracts pins it; scripts/check-scope.sh compares it with the baseline's.
import { convertPreset, shippedPresets } from '../../src/backend/preset';
import { Table, change } from '../engine/harness';
import { story } from '../inchat/story';

export type Areas = Record<string, string>;
const text = (value: unknown) => typeof value === 'string' ? value : JSON.stringify(value, null, 1);

/** The shape of a value, one line for each field: `context.chatId: string`. Text that is JSON is looked into. */
export function shape(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.length ? [...new Set(value.flatMap(item => shape(item, `${path}[]`)))] : [`${path}[]: empty`];
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => shape(item, path ? `${path}.${key}` : key));
  if (typeof value === 'string' && /^[[{]/.test(value)) try { return shape(JSON.parse(value), `${path}<json>`); } catch {}
  return [`${path}: ${value === null ? 'null' : typeof value}`];
}

export async function engine(): Promise<Areas> {
  const areas: Areas = {}, table = new Table(), { host } = table;
  Object.assign(host.persona('u1'), { description: 'Gender: Female\nAge: 24' });
  const chat = host.newChat(), view = await table.view(chat);
  const lines = story().slice(1).map(message => message.mes);
  const prompt = (name: string, result: { prompt: any[] }) => {
    areas[`prompt ${name}`] = result.prompt.map(item => `[${item.role}]\n${item.content}`).join('\n');
  };
  prompt('first reply', await table.play(chat, lines[0]!, lines[1]!));
  prompt('second reply', await table.play(chat, lines[2]!, lines[3]!));
  const third = await table.play(chat, lines[4]!, lines[5]!);
  prompt('third reply', third);
  prompt('swipe', await table.redo(chat, 'swipe', 'She says nothing.'));
  prompt('regenerate', await table.redo(chat, 'regenerate', lines[5]!));
  prompt('continue', await table.redo(chat, 'continue', ' The fire settles.'));
  prompt('impersonate', await host.generate(chat, 'impersonate', { text: 'I wait.' })); await host.settle();
  const branch = host.branch(chat, host.messages(chat)[2]!.id); await host.settle();
  prompt('branch', await table.play(branch, 'I wait.', 'She nods.'));
  await change(view.client, host, values => { values['world.notes'] = 'A note.'; });
  prompt('after a change on the page', await host.generate(chat, 'normal', { dry: true })); await host.settle();
  await view.client.call('releaseStatus'); await view.client.call('cards');
  await host.settle(400);

  for (const [side, messages] of [['to the page', view.page.seen], ['to the backend', view.page.said]] as const) {
    const types = Map.groupBy(messages as any[], message => message.type as string);
    for (const [type, sent] of types) if (!type.startsWith('rw:part')) areas[`message ${side} ${type}`] = [...new Set(sent.flatMap(message => shape(message)))].sort().join('\n');
  }
  // File names hold ids and hashes: files of one kind are one area.
  const files = Map.groupBy([...host.files], ([path]) => path.split('/').slice(0, -1).join('/') || path);
  for (const [folder, found] of files) areas[`saved ${folder}`] = [...new Set(found.flatMap(([, value]) => shape(value)))].sort().join('\n');
  areas['saved state after the story'] = text(view.core.values());
  areas.notices = host.toasts.join('\n');
  areas['errors in the log'] = table.errors().join('\n');
  for (const [name, preset] of Object.entries(shippedPresets)) areas[`preset ${name}`] = text(convertPreset(preset, name))
    .replace(/"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"/g, '"<new id>"').replace(/"importedAt": \d+/g, '"importedAt": <now>')
    // The port's own version, in the mark it leaves: a new one is no change of the preset.
    .replace(/("release": "[^"]*",\s*"version": )"[^"]*"/, '$1"<version>"');
  view.dispose(); table.backend.dispose();
  return areas;
}
