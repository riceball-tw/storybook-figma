import type { Place } from './tree';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** This close to the edge of a container, a drop goes next to it instead of into it. */
const EDGE = 8;

/**
 * Nodes and slots are wrapped in elements with `display: contents`, which leave the layout of the
 * demo alone. They have no box of their own, so measure what is inside.
 */
export function measure(wrapper: Element): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(wrapper);
  return range.getBoundingClientRect();
}

export function nodeAt(content: Element, x: number, y: number): HTMLElement | null {
  const element = document.elementsFromPoint(x, y).find((candidate) => content.contains(candidate));
  return element?.closest<HTMLElement>('[data-node]') ?? null;
}

/** Where a component lands when dropped at a point, and the line that shows it. */
export function dropPlaceAt(
  content: HTMLElement,
  x: number,
  y: number,
  movingId: string | null,
): { place: Place; line: Rect } | null {
  const slot = slotAt(content, x, y, movingId);
  if (!slot) return null;

  const children = [...slot.children].filter((child) => child.matches('[data-node]'));
  const rects = children.map(measure);
  const isRow = flowsInRow(slot);
  const index = rects.filter((rect) =>
    isRow ? rect.left + rect.width / 2 < x : rect.top + rect.height / 2 < y,
  ).length;

  const { parent, slotName } = slot.dataset;
  return {
    place: { parent: parent && slotName ? { id: parent, slot: slotName } : null, index },
    line: lineFor(rects, index, isRow, measure(slot)),
  };
}

function slotAt(content: HTMLElement, x: number, y: number, movingId: string | null) {
  const root = content.querySelector<HTMLElement>('[data-slot]');
  let node = nodeAt(content, x, y);
  // A component cannot move into itself.
  const moving = movingId && content.querySelector(`[data-node="${movingId}"]`);
  if (node && moving && moving.contains(node)) {
    return moving.parentElement!.closest<HTMLElement>('[data-slot]');
  }

  while (node) {
    const slots = [...node.querySelectorAll<HTMLElement>(`[data-parent="${node.dataset.node}"]`)];
    if (slots.length > 0 && isInside(measure(node), x, y, EDGE)) {
      return slots.find((slot) => isInside(measure(slot), x, y, 0)) ?? slots[0];
    }
    const outer = node.parentElement!.closest<HTMLElement>('[data-slot]')!;
    if (outer === root) return root;
    // Next to a child is inside its parent, unless that is close to the parent's edge as well.
    const container = outer.closest<HTMLElement>('[data-node]')!;
    if (isInside(measure(container), x, y, EDGE)) return outer;
    node = container;
  }
  return root;
}

function lineFor(rects: DOMRect[], index: number, isRow: boolean, slot: DOMRect): Rect {
  if (rects.length === 0) return { left: slot.left, top: slot.top, width: slot.width, height: 2 };
  const [before, after] = [rects[index - 1], rects[index]];
  const near = after ?? before;
  if (isRow) {
    const left = after ? (before ? (before.right + after.left) / 2 : after.left) : before.right;
    return { left: left - 1, top: near.top, width: 2, height: near.height };
  }
  const top = after ? (before ? (before.bottom + after.top) / 2 : after.top) : before.bottom;
  return { left: near.left, top: top - 1, width: near.width, height: 2 };
}

function flowsInRow(slot: HTMLElement) {
  const { display, flexDirection } = getComputedStyle(slot.parentElement!);
  return display.endsWith('flex') && flexDirection.startsWith('row');
}

const isInside = (rect: DOMRect, x: number, y: number, margin: number) =>
  x >= rect.left + margin &&
  x <= rect.right - margin &&
  y >= rect.top + margin &&
  y <= rect.bottom - margin;
