// Giving #app new HTML makes every element a new one, and so every layer the browser painted them on. A phone without
// room for the old and the new layers shows the bare background for a frame: the whole workspace flickers. So what is
// the same stays where it is, and only what differs is replaced.

// Always made anew. The scrolling maps get a listener or a place after each drawing (mountFamilyTree, showCurrentRoom).
// A file field would keep the file that was chosen, and not hear of the same one chosen again. The token button's window
// closes with each drawing, and opens again when the pointer comes to a new button under it.
const ALWAYS_NEW = '.fd-scroll-region, .bd-scroll-region, input[type=file], .brand-tokens';

/** Leaves `root` as `root.innerHTML = html` would. */
export function draw(root, html) {
  const page = document.createElement('template');
  page.innerHTML = html;
  // Read before anything changes, or each reading would lay the page out again.
  const scrolled = [...root.querySelectorAll('*')].filter(node => node.scrollTop || node.scrollLeft);
  drawChildren(root, page.content);
  for (const node of scrolled) if (node.isConnected) { node.scrollTop = 0; node.scrollLeft = 0; }
  // What was typed or chosen is no attribute, so it is not seen as a difference.
  for (const field of root.querySelectorAll('input, textarea, select')) resetField(field);
  // New elements have no focus. render() gives it back right after this.
  if (root.contains(document.activeElement)) document.activeElement.blur();
}

function resetField(field) {
  if (field.tagName === 'SELECT') {
    if ([...field.options].some(option => option.selected !== option.defaultSelected)) field.replaceWith(field.cloneNode(true));
  } else if (field.type === 'checkbox' || field.type === 'radio') {
    // Its value is left alone: without one of its own it says "on", which is not to be written into it.
    if (field.checked !== field.defaultChecked) field.checked = field.defaultChecked;
  } else if (field.type !== 'file' && (field.value !== field.defaultValue || field.validity.badInput)) field.value = field.defaultValue;
}

function drawChildren(old, next) {
  let at = old.firstChild;
  for (const node of [...next.childNodes]) {
    const after = at?.nextSibling ?? null;
    if (!at) old.appendChild(node);
    else if (!keep(at, node)) at.replaceWith(node);
    at = after;
  }
  while (at) { const after = at.nextSibling; at.remove(); at = after; }
}

// Whether `old` can stand for `node`, with its children drawn anew where they differ. An element with other attributes is
// replaced: changed in place, it would fade from its old looks to the new ones. Not so for `inert`, which has no looks:
// the whole page has it while the menu of a phone is open.
function keep(old, node) {
  if (old.nodeType !== 1 || node.nodeType !== 1) return old.isEqualNode(node);
  if (old.nodeName !== node.nodeName || old.matches(ALWAYS_NEW)) return false;
  if (old.tagName === 'SELECT' && !old.isEqualNode(node)) return false;
  const others = element => [...element.attributes].filter(({ name }) => name !== 'inert');
  if (others(old).length !== others(node).length || others(old).some(({ name, value }) => node.getAttribute(name) !== value)) return false;
  if (old.hasAttribute('inert') !== node.hasAttribute('inert')) old.toggleAttribute('inert');
  drawChildren(old, node);
  return true;
}
