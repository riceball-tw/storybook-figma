import type { Placement } from './anchor.ts';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Most deliberate first. `data-comment-id` is the opt-in hook for components. */
const STABLE_ATTRIBUTES = ['data-comment-id', 'data-testid', 'id'];

/** Ids from React's `useId` and Radix change between renders. */
const GENERATED_ID = /^(:r|«r|_r_|radix-)/;

export function createPin(target: Element, x: number, y: number): Placement {
  const rect = sizedRect(target);
  return {
    type: 'pin',
    selector: selectorFor(target),
    x: round((x - rect.left) / rect.width),
    y: round((y - rect.top) / rect.height),
    viewport: [window.innerWidth, window.innerHeight],
  };
}

export function createSection(target: Element, box: Box): Placement {
  const rect = sizedRect(target);
  return {
    type: 'section',
    selector: selectorFor(target),
    x: round((box.left - rect.left) / rect.width),
    y: round((box.top - rect.top) / rect.height),
    // Never round down to 0, which is not a valid section.
    w: Math.max(round(box.width / rect.width), 0.0001),
    h: Math.max(round(box.height / rect.height), 0.0001),
    viewport: [window.innerWidth, window.innerHeight],
  };
}

export function findElement(selector: string): Element | null {
  try {
    const element = document.querySelector(selector);
    return element && element.getClientRects().length > 0 ? element : null;
  } catch {
    return null; // Selectors from links may be invalid.
  }
}

export function toBox(placement: Placement, element: Element): Box {
  const rect = sizedRect(element);
  return {
    left: rect.left + placement.x * rect.width,
    top: rect.top + placement.y * rect.height,
    width: placement.type === 'section' ? placement.w * rect.width : 0,
    height: placement.type === 'section' ? placement.h * rect.height : 0,
  };
}

/** The topmost story element at a point, ignoring the overlay itself. */
export function elementAt(x: number, y: number, overlay: Element): Element {
  const element = document.elementsFromPoint(x, y).find((candidate) => candidate !== overlay);
  return !element || element === document.documentElement ? document.body : element;
}

/**
 * The element a dragged box should follow: the only element inside the box if there is exactly one,
 * otherwise the smallest element around the box.
 */
export function elementForBox(box: Box, overlay: Element): Element {
  let container = elementAt(box.left + box.width / 2, box.top + box.height / 2, overlay);
  while (container !== document.body && !contains(container.getBoundingClientRect(), box)) {
    container = container.parentElement ?? document.body;
  }

  const enclosed = [...container.querySelectorAll('*')].filter(
    (element) => element !== overlay && isVisible(element) && contains(box, element.getBoundingClientRect()),
  );
  const topmost = enclosed.filter((element) => !enclosed.includes(element.parentElement!));
  return topmost.length === 1 ? topmost[0] : container;
}

function selectorFor(element: Element): string {
  const path: string[] = [];
  for (let node = element; node !== document.body; node = node.parentElement!) {
    const stable = stableSelector(node);
    if (stable) return [stable, ...path].join(' > ');
    if (!node.parentElement) break;
    const siblings = [...node.parentElement.children].filter(
      (sibling) => sibling.localName === node.localName,
    );
    path.unshift(`${CSS.escape(node.localName)}:nth-of-type(${siblings.indexOf(node) + 1})`);
  }
  return ['body', ...path].join(' > ');
}

function stableSelector(element: Element): string | null {
  for (const attribute of STABLE_ATTRIBUTES) {
    const value = element.getAttribute(attribute);
    if (!value || GENERATED_ID.test(value)) continue;
    const selector = `[${attribute}="${CSS.escape(value)}"]`;
    if (document.querySelectorAll(selector).length === 1) return selector;
  }
  return null;
}

/** An empty story has a zero-height body; treat it as 1px so that offsets stay finite. */
function sizedRect(element: Element): Box {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width: Math.max(width, 1), height: Math.max(height, 1) };
}

function isVisible(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0;
}

function contains(outer: Box, inner: Box): boolean {
  return (
    outer.left <= inner.left &&
    outer.top <= inner.top &&
    outer.left + outer.width >= inner.left + inner.width &&
    outer.top + outer.height >= inner.top + inner.height
  );
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;
