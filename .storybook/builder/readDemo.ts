import { Children, Fragment, type ReactElement, type ReactNode, isValidElement } from 'react';
import type { Catalog, CatalogEntry, DemoFile } from './catalog';
import { isPropValue } from './catalog';
import { type DemoNode, createId } from './tree';

/**
 * Turns a demo back into something to edit, by looking at what its story renders. Throws if the
 * story contains anything that saving would lose, such as event handlers.
 */
export async function readDemo(demo: DemoFile, { components }: Catalog): Promise<DemoNode[]> {
  if (demo.stories.length !== 1) throw new Error('it has more than one story');
  const module = await demo.load();
  const { render } = module[demo.stories[0]];
  if (typeof render !== 'function') throw new Error('its story has no render function');

  const entries = new Map([...components.values()].map((entry) => [entry.component as unknown, entry]));
  return readNodes(render({}, {}) as ReactNode, entries);
}

function readNodes(content: ReactNode, entries: Map<unknown, CatalogEntry>): DemoNode[] {
  return Children.toArray(content).flatMap((child) => {
    if (!isValidElement(child)) throw new Error(`it has text outside of a component: "${child}"`);
    const element = child as ReactElement<Record<string, unknown>>;
    if (element.type === Fragment) return readNodes(element.props.children as ReactNode, entries);

    const entry = entries.get(element.type);
    if (!entry) throw new Error(`it uses ${describeType(element.type)}, which has no story`);
    return [readNode(element.props, entry, entries)];
  });
}

function readNode(
  props: Record<string, unknown>,
  entry: CatalogEntry,
  entries: Map<unknown, CatalogEntry>,
): DemoNode {
  const node: DemoNode = {
    id: createId(),
    type: entry.name,
    props: {},
    slots: Object.fromEntries(entry.slots.map((slot) => [slot, []])),
  };
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (entry.slots.includes(name)) {
      node.slots[name] = readNodes(value as ReactNode, entries);
    } else if (entry.fields.some((field) => field.name === name) && isPropValue(value)) {
      node.props[name] = value;
    } else {
      throw new Error(`it sets "${name}" on ${entry.name}, which cannot be edited here`);
    }
  }
  return node;
}

const describeType = (type: unknown) =>
  typeof type === 'string' ? `<${type}>` : `the component ${(type as { name?: string }).name ?? ''}`;
