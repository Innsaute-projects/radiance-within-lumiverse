// The text a message on the page was drawn from. The page shows a reply before any event or answer about it can come
// (when a chat opens, when older messages scroll in, after an edit or a swipe), and what is hidden must be hidden by
// then. React keeps with each element what it was last drawn from, so the reply is read there, at the moment it is
// drawn. Nothing is changed in it, and a page without it gives null.
export interface Drawn { content: string; isUser: boolean; isStreaming: boolean }

interface Fiber { memoizedProps: any; return: Fiber | null; child: Fiber | null; sibling: Fiber | null; alternate: Fiber | null; stateNode: any }

/** `area`: a MessageContent element. */
export function drawnFrom(area: Element): Drawn | null {
  const key = Object.keys(area).find(name => name.startsWith('__reactFiber$'));
  let fiber: Fiber | null = key ? (area as any)[key] : null;
  // The component that draws the element is its nearest parent that was given a content.
  for (let steps = 0; fiber && steps < 12; fiber = fiber.return, steps++) {
    if (typeof fiber.memoizedProps?.content !== 'string' || typeof fiber.memoizedProps.isUser !== 'boolean') continue;
    const { content, isUser, isStreaming } = onPage(fiber).memoizedProps;
    return { content, isUser, isStreaming: isStreaming === true };
  }
  return null;
}

// React has two records of a component and changes places between them. The one that counts is the one its root leads to.
function onPage(fiber: Fiber): Fiber {
  if (!fiber.alternate || fiber.alternate.memoizedProps === fiber.memoizedProps) return fiber;
  const path = [fiber];
  while (path[0]!.return) path.unshift(path[0]!.return);
  let now: Fiber | null = path[0]!.stateNode?.current ?? null;
  for (const step of path.slice(1)) {
    now = now?.child ?? null;
    while (now && now !== step && now !== step.alternate) now = now.sibling;
  }
  return now ?? fiber;
}
