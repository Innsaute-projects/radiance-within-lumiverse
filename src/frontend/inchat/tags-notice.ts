// The message of shared/tags-preset.ts on the chat page.
import type { RadianceClient } from '../../shared/contract.ts';
import { tagsPresetNote } from '../../shared/tags-preset.ts';
import { meguminRunning } from './megumin.ts';
import { writesStory } from './readers.ts';

export const tagsNote = (client: RadianceClient): string | null => tagsPresetNote(client.core?.snapshot.context, meguminRunning());

/**
 * Says it once for each preset when a story reply is asked for, to those who never open a window of ours. redraw: of the
 * windows that show it, which draw only what differs. Megumin Suite says nothing when it is switched on or off, so it is
 * asked for every second while such a preset is in use.
 */
export function attachTagsNotice(client: RadianceClient, redraw: () => void): () => void {
  const said = new Set<string>();
  const watch = setInterval(() => { if (client.core?.snapshot.context.presetTags) redraw(); }, 1000);
  const stop = client.onChange(what => {
    const { running, context } = client.core?.snapshot ?? {};
    if (what !== 'generating' || !running || !writesStory(running.type) || said.has(context!.presetName!)) return;
    const note = tagsNote(client);
    if (!note) return;
    said.add(context!.presetName!);
    void client.call('toast', { kind: 'warning', text: `Radiance Within is off. ${note} The button is in its drawer tab.` }).catch(() => {});
  });
  return () => { stop(); clearInterval(watch); };
}
