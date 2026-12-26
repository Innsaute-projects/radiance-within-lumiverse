// Upstream draws its page by giving #app new HTML, whatever changed. Every element is then a new one, and so is every
// layer the browser painted them on: a phone without room for the old and the new ones shows the bare background for a
// frame. So what is the same stays where it is, and only what differs is replaced.

/**
 * The scrolling maps get a listener or a place from upstream after each drawing, as new elements (mountFamilyTree,
 * showCurrentRoom). A file field would keep the file that was chosen, and not hear of the same one chosen again. The token
 * button's window closes with each drawing, and opens again when the pointer comes to a new button under it.
 */
const ALWAYS_NEW = '.fd-scroll-region, .bd-scroll-region, input[type=file], .brand-tokens';

/** Leaves `root` as `root.innerHTML = html` would. */
export function draw(root: HTMLElement, html: string): void {
  const page = document.createElement('template');
  page.innerHTML = html;
  // Read before anything changes, or each reading would lay the page out again.
  const scrolled = [...root.querySelectorAll('*')].filter(node => node.scrollTop || node.scrollLeft);
  drawChildren(root, page.content);
  for (const node of scrolled) if (node.isConnected) { node.scrollTop = 0; node.scrollLeft = 0; }
  // What was typed or chosen is no attribute, so it is not seen as a difference.
  for (const field of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')) {
    if (field instanceof HTMLSelectElement) { if ([...field.options].some(option => option.selected !== option.defaultSelected)) field.replaceWith(field.cloneNode(true)); continue; }
    // Without a value of its own a box still says "on", which is not to be written into it.
    if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) { if (field.checked !== field.defaultChecked) field.checked = field.defaultChecked; }
    else if (field.type !== 'file' && (field.value !== field.defaultValue || field.validity.badInput)) field.value = field.defaultValue;
  }
  // New elements have no focus. Upstream gives it back right after this, or where there is nothing to give it to, elsewhere.
  if (root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
}

function drawChildren(old: ParentNode & Node, next: ParentNode & Node): void {
  let at = old.firstChild;
  for (const node of [...next.childNodes]) {
    const after: ChildNode | null = at?.nextSibling ?? null;
    if (!at) old.appendChild(node);
    else if (!keep(at, node)) at.replaceWith(node);
    at = after;
  }
  while (at) { const after: ChildNode | null = at.nextSibling; at.remove(); at = after; }
}

/**
 * Whether `old` can stand for `node`, with its children drawn anew where they differ. An element with other attributes is
 * replaced: changed in place, it would fade from its old looks to the new ones. Not so for `inert`, which has no looks: the
 * whole page has it while the menu of a phone is open.
 */
function keep(old: Node, node: Node): boolean {
  if (!(old instanceof Element && node instanceof Element)) return old.isEqualNode(node);
  if (old.matches(ALWAYS_NEW) || old.tagName === 'SELECT' && !old.isEqualNode(node)) return false;
  if (old.nodeName !== node.nodeName ) return false;
  const others = (element: Element) => [...element.attributes].filter(({ name }) => name !== 'inert');
  if (others(old).length !== others(node).length || others(old).some(({ name, value }) => node.getAttribute(name) !== value)) return false;
  if (old.hasAttribute('inert') !== node.hasAttribute('inert')) old.toggleAttribute('inert');
  drawChildren(old, node);
  return true;
}
