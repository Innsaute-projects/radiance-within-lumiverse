// Which Body State notice goes on moving: the newest one, for as long as the body is still in as bad a way as it says
// (decisions.md, D-58, D-62). Upstream's moves under the chat's last message only, so it stops with your next one.
import { bloodTracker } from '#up/ui/blood-loss.js';
import { BLOOD_BELOW, woundStage } from '#up/ui/body-alerts.js';

/** Upstream's bodyAlerts(): the notices by the number of their message, and what a patch tells along (scripts/patches.ts). */
export type Hurt = Map<number, { stage: number }> & { told?: Set<string>; drained?: boolean };

/**
 * How bad it stands now with what the replies told of, in upstream's stages: 0 for nothing to tell, 3 for dying. A leg lost before
 * the story began is none of that. `view`: the body as it is now, also after a change by hand, from upstream's body service.
 * `losses`: whether a part that is gone counts by itself.
 */
export function bodyStage(view: any, { told, drained }: Pick<Hurt, 'told' | 'drained'>, losses = false): number {
  if (!view) return 0;
  const wounds = [['regions', view['bodyState.regions']], ['organs', view['bodyState.organs']]].flatMap(([kind, parts]) =>
    (parts ?? []).filter((part: any) => told?.has(`${kind}:${part.id}`)).map((part: any): number => {
      const stage = woundStage({ ...part, kind });
      // Upstream's first stage for a lost part is the loss alone: it does not bleed, and nothing is wrong with it that could be mended.
      return part.severity === 'lost' && stage === 1 && !losses ? 0 : stage;
    }));
  const blood = bloodTracker({ trackers: view['bodyState.trackers'] ?? [] }), share = drained && blood?.max > 0 ? blood.value / blood.max : 1;
  return Math.max(0, ...wounds, BLOOD_BELOW.find(([below]: [number, number]) => share < below)?.[1] ?? 0);
}

/** The number of the message whose notice moves; 0 for none. `size`: how many the chat has. */
export function beatingAt(hurt: Hurt | null, view: () => unknown, size: number): number {
  const at = Math.max(0, ...hurt?.keys() ?? []);
  // A loss never heals, so its heart stops with your next message, as upstream's does.
  return at && bodyStage(view(), hurt!, at === size) >= hurt!.get(at)!.stage ? at : 0;
}
