// Which Body State notice goes on moving: the newest one, for as long as the body is still in as bad a way as it says
// (decisions.md, D-58). Upstream's moves under the chat's last message only, so it stops with your next one.
import { BLOOD_BELOW, woundStage } from '#up/ui/body-alerts.js';

/**
 * How bad it stands with the body now, in upstream's stages: 0 for nothing to tell, 3 for dying. `view`: upstream's body service.
 * Of the wounds only those a reply told of count, as in the notices: a leg lost before the story began keeps no heart beating.
 */
export function bodyStage(view: any): number {
  if (!view) return 0;
  const told = new Set((view.bodyHistory ?? []).map((entry: any) => `${entry.kind}:${entry.id}`));
  const wounds = [['regions', view['bodyState.regions']], ['organs', view['bodyState.organs']]].flatMap(([kind, parts]) => (parts ?? []).filter((part: any) => told.has(`${kind}:${part.id}`)).map((part: any): number => woundStage({ ...part, kind })));
  // As bloodOf() and bloodStage() of upstream's body-alerts.js, which it keeps to itself.
  const trackers: any[] = view['bodyState.trackers'] ?? [], blood = trackers.find(item => item.id === 'blood') ?? trackers.find(item => /^blood$/i.test(item.label?.trim() ?? ''));
  const share = blood?.max > 0 ? blood.value / blood.max : 1;
  return Math.max(0, ...wounds, BLOOD_BELOW.find(([below]: [number, number]) => share < below)?.[1] ?? 0);
}

/** The number of the message whose notice moves; 0 for none. `hurt`: the notices by the number of their message. */
export function beatingAt(hurt: Map<number, { stage: number }> | null, view: () => unknown): number {
  const at = Math.max(0, ...hurt?.keys() ?? []);
  return at && bodyStage(view()) >= hurt!.get(at)!.stage ? at : 0;
}
