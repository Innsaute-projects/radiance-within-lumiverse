// Switches this person to the Radiance Within preset. The backend adds or restores it, but only Lumiverse's own page
// can select one, so both steps stand here, for the in-chat buttons and for the workspace window alike.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';
import { RELEASE_MESSAGES } from '#up/host-buttons.js';
import type { RadianceClient } from '../../shared/contract.ts';

export interface UsePresetOptions { restore?: boolean; name?: string }

const ACTION = { kind: 'entity_action', id: 'switch_preset' } as const;

/**
 * Returns upstream's useRelease states: 'added', 'selected' or 'changed' when the preset is selected now, and
 * 'not-selected' when it is there but Lumiverse would not switch to it. Never rejects. `wanted` is asked before
 * the preset is selected: once it says no, because another one was chosen meanwhile, that one stays.
 */
export async function useRadiancePreset(ctx: SpindleFrontendContext, client: RadianceClient, options: UsePresetOptions = {}, wanted = () => true): Promise<{ state: string }> {
  let result: { state: string; presetId?: string };
  try { result = await client.call('useRelease', options); } catch (error) {
    console.warn('[Radiance Within] The preset could not be added.', error);
    return { state: 'unavailable' };
  }
  // Without an id there is nothing to select: the state says why.
  if (!result?.presetId) return { state: result?.state ?? 'unavailable' };
  if (!wanted()) return { state: 'not-selected' };
  try {
    // A host without the action, or without any, throws.
    await ctx.host.surfaces!.invoke(ACTION, { presetId: result.presetId });
  } catch (error) {
    console.warn('[Radiance Within] Lumiverse did not switch to the preset.', error);
    return { state: 'not-selected' };
  }
  return { state: result.state };
}

/** How long Lumiverse may take to use the preset it was told to select: `settle` of upstream's useRelease. */
const PRESET_WAIT = 4000;

/**
 * Waits until the open chat uses the preset just selected: a Radiance Within one, and where one was picked by name, that
 * one. False when Lumiverse does not in time, or once `wanted` says no.
 */
export async function presetInUse(client: RadianceClient, { name, wanted = () => true }: { name?: string; wanted?: () => boolean } = {}): Promise<boolean> {
  const until = Date.now() + PRESET_WAIT;
  while (wanted()) {
    // Not readers.active(), which is true while another chat is on its way.
    const now = client.core?.snapshot.context;
    if (now?.presetActive && (!name || now.presetName === name)) return true;
    if (Date.now() >= until) break;
    await new Promise(done => setTimeout(done, 100));
  }
  return false;
}

/** Upstream's words for the outcome (RELEASE_MESSAGES); the build puts this app's name in them (scripts/patches.ts). */
export const presetOutcome = (state: string): string => (RELEASE_MESSAGES as Record<string, string>)[state] ?? RELEASE_MESSAGES.unavailable;
/** Selected, and still another one in use, because it is bound (ChatContext.presetBound): Lumiverse goes back to that one by itself. `chosen`: the name, where one was picked by name. */
export const boundPresetGoesFirst = (inUse: string | null | undefined, chosen?: string): string => {
  const it = chosen ? `“${chosen}”` : 'Radiance Within';
  return `The ${it} preset was selected, but this chat still uses “${inUse ?? 'another preset'}”, which is bound to the chat, the character, the persona or the connection. Change that binding in Lumiverse to use ${it} here.`;
};
export const presetWorked = (state: string): boolean => ['added', 'selected', 'changed'].includes(state);
