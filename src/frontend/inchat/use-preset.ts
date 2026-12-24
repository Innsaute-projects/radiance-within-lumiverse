// Switches this person to the Radiance Within preset. The backend adds or restores it, but only Lumiverse's own page
// can select one, so both steps stand here, for the in-chat buttons and for the workspace window alike.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { releaseName } from '#up/release/contract.js';
import type { RadianceClient } from '../../shared/contract.ts';

export interface UsePresetOptions { restore?: boolean; name?: string }

const ACTION = { kind: 'entity_action', id: 'switch_preset' } as const;

/**
 * Returns upstream's useRelease states: 'added', 'selected' or 'changed' when the preset is selected now, and
 * 'not-selected' when it is there but Lumiverse would not switch to it. Never rejects.
 */
export async function useRadiancePreset(ctx: SpindleFrontendContext, client: RadianceClient, options: UsePresetOptions = {}): Promise<{ state: string }> {
  let result: { state: string; presetId?: string };
  try { result = await client.call('useRelease', options); } catch (error) {
    console.warn('[Radiance Within] The preset could not be added.', error);
    return { state: 'unavailable' };
  }
  // Without an id there is nothing to select: the state says why.
  if (!result?.presetId) return { state: result?.state ?? 'unavailable' };
  try {
    const surfaces = ctx.host.surfaces;
    // Older hosts have no such action.
    if (!surfaces?.list([ACTION.kind]).some(surface => surface.id === ACTION.id)) return { state: 'not-selected' };
    await surfaces.invoke(ACTION, { presetId: result.presetId });
  } catch (error) {
    console.warn('[Radiance Within] Lumiverse did not switch to the preset.', error);
    return { state: 'not-selected' };
  }
  return { state: result.state };
}

const PICK = `Lumiverse did not switch to the preset. Choose “${releaseName}” in Lumiverse’s preset list yourself.`;
// Upstream's RELEASE_MESSAGES, where they named SillyTavern.
const SAID: Record<string, string> = {
  added: 'The Radiance Within preset was added and selected.',
  selected: 'The Radiance Within preset is selected.',
  changed: 'The Radiance Within preset is selected. It was edited: Radiance Within still runs with it. Restore the original on the workspace’s Preset page if replies look wrong.',
  'not-selected': PICK,
  'not-chat-completion': 'Radiance Within needs a chat model. Choose a connection in Lumiverse first.',
  'file-missing': 'The preset is missing from the extension. Reinstall Radiance Within.',
  unavailable: `The preset could not be added. Radiance Within needs the “presets” permission for that. If it is there already, choose “${releaseName}” in Lumiverse’s preset list yourself.`,
};
/** The outcome in plain words. */
export const presetOutcome = (state: string): string => SAID[state] ?? SAID.unavailable!;
export const presetWorked = (state: string): boolean => ['added', 'selected', 'changed'].includes(state);
