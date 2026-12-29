// Which Body State notice goes on moving: the newest one, for as long as the body is still in as bad a way as it says
// (decisions.md, D-58). Upstream's moves under the chat's last message only, so it stops with your next one.
import { BLOOD_BELOW, woundStage } from '#up/ui/body-alerts.js';

/** Upstream's bodyAlerts(): the notices by the number of their message, and what a patch tells along (scripts/patches.ts). */
export type Hurt = Map<number, { stage: number }> & { told?: Set<string>; drained?: boolean };

/**
 * How bad it stands now with what the replies told of, in upstream's stages: 0 for nothing to tell, 3 for dying. A leg lost before
 * the story began is none of that. `view`: the body as it is now, also after a change by hand, from upstream's body service.
 */
export function bodyStage(view: any, { told, drained }: Pick<Hurt, 'told' | 'drained'>): number {
  if (!view) return 0;
  const wounds = [['regions', view['bodyState.regions']], ['organs', view['bodyState.organs']]].flatMap(([kind, parts]) =>
    (parts ?? []).filter((part: any) => told?.has(`${kind}:${part.id}`)).map((part: any): number => woundStage({ ...part, kind })));
  // As bloodOf() and bloodStage() of upstream's body-alerts.js, which it keeps to itself.
  const trackers: any[] = view['bodyState.trackers'] ?? [], blood = trackers.find(item => item.id === 'blood') ?? trackers.find(item => /^blood$/i.test(item.label?.trim() ?? ''));
  const share = drained && blood?.max > 0 ? blood.value / blood.max : 1;
  return Math.max(0, ...wounds, BLOOD_BELOW.find(([below]: [number, number]) => share < below)?.[1] ?? 0);
}

/** The number of the message whose notice moves; 0 for none. */
export function beatingAt(hurt: Hurt | null, view: () => unknown): number {
  const at = Math.max(0, ...hurt?.keys() ?? []);
  return at && bodyStage(view(), hurt!) >= hurt!.get(at)!.stage ? at : 0;
}
