// Follows the messages Lumiverse has on the page. Its chat list is virtual: rows come and go while you scroll, and the
// whole list goes with the chat. Listeners hear about every change of a message's own page contents before it is painted.
import type { SpindleFrontendContext } from 'lumiverse-spindle-types';

export type ListListener = (touched: Set<Element>, rows: boolean) => void;
export interface ChatList {
  /** Every message on the page: its id, and the outermost element that belongs to it. */
  rows(): { id: string; row: Element }[];
  /**
   * Runs before the change is painted. `touched` holds the message elements whose contents changed; `rows` says that
   * messages came or went, and not only the text of one that is being written.
   */
  onChange(listener: ListListener): () => void;
  /** Looks for the list again, after another chat was opened. */
  find(): void;
  dispose(): void;
}

export function createChatList(ctx: SpindleFrontendContext): ChatList {
  const listeners = new Set<ListListener>();
  let list: Element | null = null, disposed = false;

  function rows() {
    const seen = new Set<string>(), found: { id: string; row: Element }[] = [];
    // A message's row and its bubble may both carry its id: the row comes first.
    for (const { messageId, element } of ctx.dom.listMessageElements()) if (!seen.has(messageId)) { seen.add(messageId); found.push({ id: messageId, row: element }); }
    return found;
  }
  function tell(touched: Set<Element>, moved: boolean) {
    if (!touched.size && !moved) return;
    for (const listener of listeners) listener(touched, moved);
    // What the listeners just did to the messages themselves is no news to them.
    contents.takeRecords();
  }

  const contents = new MutationObserver(changes => {
    const touched = new Set<Element>();
    let moved = false;
    for (const { target, addedNodes } of changes) {
      moved ||= target === list || target.parentNode === list;
      const own = rowOf(target);
      if (own) touched.add(own);
      else for (const node of addedNodes) if (node instanceof Element) { const row = rowOf(node); if (row) touched.add(row); }
    }
    tell(touched, moved);
  });
  // HTML with styles of its own is drawn in a shadow root, which no observer from outside sees; Lumiverse says when.
  const DRAWN = 'lumiverse:message-content-layout';
  function drawn(event: Event) {
    const row = event.target instanceof Element && event.target.shadowRoot ? rowOf(event.target) : null;
    if (row) tell(new Set([row]), false);
  }
  // The child of the list that a node belongs to.
  function rowOf(node: Node): Element | null {
    if (!list || node === list || !list.contains(node)) return null;
    let row: Node = node;
    while (row.parentNode && row.parentNode !== list) row = row.parentNode;
    return row instanceof Element && ctx.dom.getMessageId(row) ? row : null;
  }

  // Until a message stands on the page, every change of the page may bring the list; found, only the list is watched.
  // A list that is taken away shrinks to nothing, which the size observer reports.
  const page = new MutationObserver(find);
  const gone = new ResizeObserver(() => { if (list && !list.isConnected) find(); });
  function find() {
    if (disposed) return;
    const first = rows()[0]?.row.parentElement ?? null;
    if (first === list && (first || watching)) return;
    contents.disconnect(); gone.disconnect(); list?.removeEventListener(DRAWN, drawn);
    list = first;
    if (first) {
      page.disconnect(); watching = false;
      contents.observe(first, { childList: true, subtree: true, characterData: true });
      gone.observe(first);
      first.addEventListener(DRAWN, drawn);
      tell(new Set(rows().map(item => item.row)), true);
    } else if (!watching) { watching = true; page.observe(document.body, { childList: true, subtree: true }); }
  }
  let watching = false;
  find();

  return {
    rows,
    onChange(listener) { listeners.add(listener); const now = new Set(rows().map(item => item.row)); if (now.size) listener(now, true); return () => listeners.delete(listener); },
    find,
    dispose() { disposed = true; list?.removeEventListener(DRAWN, drawn); contents.disconnect(); gone.disconnect(); page.disconnect(); listeners.clear(); },
  };
}
