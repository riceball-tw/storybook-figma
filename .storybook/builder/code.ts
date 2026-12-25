import type { Catalog, CatalogEntry } from './catalog';
import type { DemoNode, PropValue } from './tree';

const MAX_LINE_LENGTH = 100;

/** Component names and file names are the same, so both have to be valid. */
export const isValidName = (name: string) => /^[A-Z][A-Za-z0-9]*$/.test(name);

/** "sign up form" -> "SignUpForm" */
export const toName = (text: string) =>
  text.replace(/(?:^|[^A-Za-z0-9]+)([A-Za-z0-9]|$)/g, (_, letter: string) => letter.toUpperCase());

/** The source of a story file, written the way a person would. */
export function generateStory(nodes: DemoNode[], { components }: Catalog, directory: string) {
  const used = new Set<string>();
  collectTypes(nodes, used);
  const imports = [...used]
    .sort()
    .map((type) => importLine(components.get(type)!, directory))
    .join('');

  return `import type { Meta, StoryObj } from '@storybook/react-vite';
${imports}
export default {} satisfies Meta;

export const Default: StoryObj = {
  render: () => (
${generateRoot(nodes)}
  ),
};
`;
}

function generateRoot(nodes: DemoNode[]) {
  if (nodes.length === 1) return generateNode(nodes[0], 4);
  const children = nodes.map((node) => `${generateNode(node, 6)}\n`).join('');
  return `    <>\n${children}    </>`;
}

function generateNode({ type, props, slots }: DemoNode, indent: number): string {
  const space = ' '.repeat(indent);
  const { children: text, ...attributeProps } = props;
  const attributes = Object.entries(attributeProps).map(([name, value]) => attribute(name, value));

  for (const [name, nodes] of Object.entries(slots)) {
    if (name === 'children' || nodes.length === 0) continue;
    const content =
      nodes.length === 1
        ? generateNode(nodes[0], indent + 4)
        : `${space}    <>\n${nodes.map((node) => generateNode(node, indent + 6)).join('\n')}\n${space}    </>`;
    attributes.push(`${name}={\n${content}\n${space}  }`);
  }

  const children = (slots.children ?? []).map((node) => generateNode(node, indent + 2)).join('\n');
  const inline = text === undefined ? '' : textChild(text);
  const fits = (line: string) => line.length <= MAX_LINE_LENGTH && !line.includes('\n');

  const oneLine = [`<${type}`, ...attributes].join(' ');
  const opening = (end: string) =>
    fits(space + oneLine + end)
      ? `${space}${oneLine}${end}`
      : `${space}<${type}\n${attributes.map((item) => `${space}  ${item}\n`).join('')}${space}${end.trim()}`;

  if (children) return `${opening('>')}\n${children}\n${space}</${type}>`;
  if (!inline) return opening(' />');
  const line = `${space}${oneLine}>${inline}</${type}>`;
  return fits(line) ? line : `${opening('>')}\n${space}  ${inline}\n${space}</${type}>`;
}

function attribute(name: string, value: PropValue) {
  if (value === true) return name;
  if (typeof value !== 'string') return `${name}={${value}}`;
  return /["&\\\n\r]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`;
}

/** JSX trims whitespace and gives some characters a meaning. */
function textChild(value: PropValue) {
  if (typeof value !== 'string') return `{${value}}`;
  return /[{}<>&\n\r]|^\s|\s$|^$/.test(value) ? `{${JSON.stringify(value)}}` : value;
}

function importLine({ name, isDefaultExport, file }: CatalogEntry, directory: string) {
  const from = directory.split('/');
  const to = file.replace(/\.\w+$/, '').split('/');
  while (from.length > 0 && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  const path = `${from.length > 0 ? '../'.repeat(from.length) : './'}${to.join('/')}`;
  return `import ${isDefaultExport ? name : `{ ${name} }`} from '${path}';\n`;
}

function collectTypes(nodes: DemoNode[], types: Set<string>) {
  for (const node of nodes) {
    types.add(node.type);
    Object.values(node.slots).forEach((children) => collectTypes(children, types));
  }
}
