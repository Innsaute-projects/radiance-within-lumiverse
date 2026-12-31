// Which notices came in moving. It is noted in the page, frame by frame: a test that looks after a pause can be too late on a
// busy machine. For page.evaluate(), so it uses nothing from outside.
export function watchNotices(): void {
  const seen = new Set<Element>(), page = window as any;
  page.cameIn = [] as string[];
  /** For each time they came to rest: whether something in them was still moving that would have ended. */
  page.cutOff = [] as boolean[];
  const remove = DOMTokenList.prototype.remove;
  let node: Element | null = null;
  DOMTokenList.prototype.remove = function (...names: string[]) {
    // Taken away again by every later end of the same moment: on a busy machine many come in one frame.
    if (names.includes('is-new') && this.contains('is-new')) { node = [...seen].find(one => one.classList === this) ?? null; if (node) page.cutOff.push(node.getAnimations({ subtree: true }).some(one => one.playState === 'running' && one.effect!.getComputedTiming().endTime !== Infinity)); }
    return remove.apply(this, names);
  };
  const look = () => {
    for (const row of document.querySelectorAll<HTMLElement>('[data-message-id]')) for (const host of row.querySelectorAll('[data-spindle-inj-id] > div')) {
      const found = host.shadowRoot?.querySelector('.radiance-notices');
      if (!found) continue;
      if (!found.classList.contains('is-new')) seen.delete(found);
      else if (!seen.has(found)) { seen.add(found); page.cameIn.push(row.dataset.messageId!); }
    }
    requestAnimationFrame(look);
  };
  look();
}
