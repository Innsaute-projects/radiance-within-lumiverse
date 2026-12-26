// The message for a preset made of [[tags]], such as the original's own preset file for SillyTavern. In the original such a
// preset runs, because its tags are filled in; here nothing fills them, and "off" alone would not say why. Only this port has
// it. CHANGES.md ("The message for [[tags]] presets") says how to take it out.
import type { ChatContext } from './contract';

/**
 * Why the preset in use does not count, in plain words, or null when it is no such preset. While Megumin Suite runs, a
 * preset may be meant for it, unless it goes by our name.
 */
export function tagsPresetNote(context: ChatContext | undefined, meguminRuns: boolean): string | null {
  const { presetTags, presetName } = context ?? {};
  if (!presetTags || !presetName) return null;
  // Lumiverse names an imported preset after its file: “Radiance_Within_V1.0_Alpha”.
  const ours = /^radiance[\s_-]*within/i.test(presetName);
  if (!ours && meguminRuns) return null;
  return `“${presetName}” ${ours ? 'is made for SillyTavern. Its [[tags]] are not filled in here.' : 'is made of [[tags]], which nothing fills in here.'} Press “Use the Radiance Within preset” to get the one that works in Lumiverse.`;
}
