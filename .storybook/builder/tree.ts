export type PropValue = string | number | boolean;

/** A component in a demo. */
export interface DemoNode {
  id: string;
  type: string;
  props: Record<string, PropValue>;
  /** Child components by prop name, usually `children`. */
  slots: Record<string, DemoNode[]>;
}

/** A position among the children of a component, or at the top level. */
export interface Place {
  parent: { id: string; slot: string } | null;
  index: number;
}

export const createId = () => Math.random().toString(36).slice(2, 10);

export function findNode(nodes: DemoNode[], id: string): DemoNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    for (const children of Object.values(node.slots)) {
      const found = findNode(children, id);
      if (found) return found;
    }
  }
  return null;
}

export function findPlace(
  nodes: DemoNode[],
  id: string,
  parent: Place['parent'] = null,
): Place | null {
  const index = nodes.findIndex((node) => node.id === id);
  if (index >= 0) return { parent, index };
  for (const node of nodes) {
    for (const [slot, children] of Object.entries(node.slots)) {
      const place = findPlace(children, id, { id: node.id, slot });
      if (place) return place;
    }
  }
  return null;
}

export function childrenAt(nodes: DemoNode[], parent: Place['parent']): DemoNode[] {
  return parent ? (findNode(nodes, parent.id)?.slots[parent.slot] ?? []) : nodes;
}

export function insertNode(nodes: DemoNode[], node: DemoNode, { parent, index }: Place) {
  const insert = (children: DemoNode[]) => [
    ...children.slice(0, index),
    node,
    ...children.slice(index),
  ];
  if (!parent) return insert(nodes);
  return updateNode(nodes, parent.id, (target) => ({
    ...target,
    slots: { ...target.slots, [parent.slot]: insert(target.slots[parent.slot] ?? []) },
  }));
}

export function updateNode(
  nodes: DemoNode[],
  id: string,
  update: (node: DemoNode) => DemoNode,
): DemoNode[] {
  return nodes.map((node) =>
    node.id === id
      ? update(node)
      : { ...node, slots: mapSlots(node.slots, (children) => updateNode(children, id, update)) },
  );
}

export function removeNode(nodes: DemoNode[], id: string): DemoNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => ({ ...node, slots: mapSlots(node.slots, (children) => removeNode(children, id)) }));
}

/** `place` counts as before the move. Moving a component into itself changes nothing. */
export function moveNode(nodes: DemoNode[], id: string, place: Place): DemoNode[] {
  const node = findNode(nodes, id);
  const from = findPlace(nodes, id);
  if (!node || !from || (place.parent && findNode([node], place.parent.id))) return nodes;

  const isSameList =
    from.parent?.id === place.parent?.id && from.parent?.slot === place.parent?.slot;
  const index = isSameList && from.index < place.index ? place.index - 1 : place.index;
  return insertNode(removeNode(nodes, id), node, { ...place, index });
}

export function cloneNode(node: DemoNode): DemoNode {
  return {
    ...node,
    id: createId(),
    slots: mapSlots(node.slots, (children) => children.map(cloneNode)),
  };
}

function mapSlots(slots: DemoNode['slots'], map: (children: DemoNode[]) => DemoNode[]) {
  return Object.fromEntries(Object.entries(slots).map(([name, children]) => [name, map(children)]));
}
