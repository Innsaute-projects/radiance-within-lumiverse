// The message for a preset made of [[tags]], such as the original's own preset file for SillyTavern. In the original such a
// preset runs, because its tags are filled in; here nothing fills them, and "off" alone would not say why. Only this port has
// it. CHANGES.md ("Setup and presets") says what belongs to it, for when it is to go.
import type { RadianceClient } from '../../shared/contract.ts';
import { meguminRunning } from './megumin.ts';
import { writesStory } from './readers.ts';

/**
 * Why the preset in use does not count, in plain words, or null when it is no such preset. While Megumin Suite runs, a
 * preset may be meant for it, unless it goes by our name.
 */
export function tagsPresetNote(client: RadianceClient): string | null {
  const { presetTags, presetName } = client.core?.snapshot.context ?? {};
  if (!presetTags || !presetName) return null;
  // Lumiverse names an imported preset after its file: “Radiance_Within_V1.0_Alpha”.
  const ours = /^radiance[\s_-]*within/i.test(presetName);
  if (!ours && meguminRunning()) return null;
  return `“${presetName}” ${ours ? 'is made for SillyTavern. Its [[tags]] are not filled in here.' : 'is made of [[tags]], which nothing fills in here.'} Press “Use the Radiance Within preset” to get the one that works in Lumiverse.`;
}

/**
 * Says it once for each preset when a story reply is asked for, to those who never open a window of ours. redraw: the
 * drawer's, which draws only what differs. Megumin Suite says nothing when it is switched on or off, so it is asked for
 * every second while such a preset is in use.
 */
export function attachTagsNotice(client: RadianceClient, redraw: () => void): () => void {
  const said = new Set<string>();
  const watch = setInterval(() => { if (client.core?.snapshot.context.presetTags) redraw(); }, 1000);
  const stop = client.onChange(what => {
    const { running, context } = client.core?.snapshot ?? {};
    if (what !== 'generating' || !running || !writesStory(running.type) || said.has(context!.presetName!)) return;
    const note = tagsPresetNote(client);
    if (!note) return;
    said.add(context!.presetName!);
    void client.call('toast', { kind: 'warning', text: `Radiance Within is off. ${note} The button is in its drawer tab.` }).catch(() => {});
  });
  return () => { stop(); clearInterval(watch); };
}
