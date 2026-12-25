import type { ElementType } from 'react';
import { type PropType, loadDocgen } from './docgen';
import { type DemoNode, type PropValue, createId } from './tree';

export interface Field {
  name: string;
  control: 'text' | 'number' | 'boolean' | 'select';
  options: (string | number)[];
  required: boolean;
  defaultValue?: string;
}

/** A component that demos can use. */
export interface CatalogEntry {
  /** Export name, which is also what the generated code calls it. */
  name: string;
  isDefaultExport: boolean;
  /** Relative to the project, e.g. `src/Button.tsx`. */
  file: string;
  component: ElementType;
  fields: Field[];
  slots: string[];
  initialProps: Record<string, PropValue>;
}

export interface DemoFile {
  name: string;
  file: string;
  /** Export names. */
  stories: string[];
  load: () => Promise<StoryModule>;
}

export interface Catalog {
  components: Map<string, CatalogEntry>;
  demos: DemoFile[];
}

export interface StoryModule {
  default: { component?: ElementType; args?: Record<string, unknown> };
  [story: string]: { args?: Record<string, unknown>; render?: unknown };
}

/** The result of `import.meta.glob`, and the project directory of the file that called it. */
export interface StoryModules {
  files: Record<string, () => Promise<unknown>>;
  from: string;
}

interface IndexEntry {
  id: string;
  type: string;
  importPath: string;
  componentPath?: string;
  exportName: string;
}

/** Every component with a story can be used, so there is nothing to register. */
export async function loadCatalog(stories: StoryModules, demoDirectory: string): Promise<Catalog> {
  const modules = new Map(
    Object.entries(stories.files).map(([path, load]) => [
      new URL(path, `file:///${stories.from}/`).pathname.slice(1),
      load as () => Promise<StoryModule>,
    ]),
  );
  const response = await fetch('index.json');
  if (!response.ok) throw new Error(`the story index could not be loaded (${response.status})`);
  const { entries } = (await response.json()) as { entries: Record<string, IndexEntry> };

  const storiesByFile = new Map<string, IndexEntry[]>();
  for (const entry of Object.values(entries)) {
    const file = projectPath(entry.importPath);
    if (entry.type === 'story' && modules.has(file)) {
      storiesByFile.set(file, [...(storiesByFile.get(file) ?? []), entry]);
    }
  }

  const demos: DemoFile[] = [];
  const loading: Promise<CatalogEntry | null>[] = [];
  for (const [file, entries] of storiesByFile) {
    const load = modules.get(file)!;
    const [story] = entries;
    if (file.startsWith(`${demoDirectory}/`)) {
      demos.push({
        name: file.slice(demoDirectory.length + 1).replace(/\.stories\.\w+$/, ''),
        file,
        stories: entries.map((entry) => entry.exportName),
        load,
      });
    } else if (story.componentPath) {
      loading.push(loadComponent(story, projectPath(story.componentPath), load));
    }
  }

  const components = (await Promise.all(loading)).filter((entry) => entry !== null);
  components.sort((a, b) => a.name.localeCompare(b.name));
  return { demos, components: new Map(components.map((entry) => [entry.name, entry])) };
}

async function loadComponent(
  story: IndexEntry,
  file: string,
  load: () => Promise<StoryModule>,
): Promise<CatalogEntry | null> {
  const [module, docgen] = await Promise.all([load(), loadDocgen(story.id.split('--')[0])]);
  const { component } = module.default;
  if (!component || !docgen) return null;

  const isDefaultExport = docgen.exportName === 'default';
  const fields: Field[] = [];
  const slots: string[] = [];
  for (const { type, ...prop } of docgen.props) {
    const control = controlFor(type);
    if (control) fields.push({ ...prop, control, options: type.name === 'enum' ? type.value : [] });
    else if (isSlot(type)) slots.push(prop.name);
  }

  // The first story shows the component as it is meant to be used.
  const args = { ...module.default.args, ...module[story.exportName]?.args };
  const initialProps: CatalogEntry['initialProps'] = {};
  for (const field of fields) {
    const value = args[field.name];
    if (isPropValue(value)) initialProps[field.name] = value;
    else if (field.required) initialProps[field.name] = emptyValue(field);
  }

  const name = isDefaultExport ? file.replace(/^.*\/|\.\w+$/g, '') : docgen.exportName;
  return { name, isDefaultExport, file, component, fields, slots, initialProps };
}

export const createNode = (entry: CatalogEntry): DemoNode => ({
  id: createId(),
  type: entry.name,
  props: { ...entry.initialProps },
  slots: Object.fromEntries(entry.slots.map((slot) => [slot, []])),
});

export const isPropValue = (value: unknown): value is PropValue =>
  ['string', 'number', 'boolean'].includes(typeof value);

const projectPath = (path: string) => path.replace(/^\.\//, '');

function controlFor(type: PropType): Field['control'] | null {
  if (type.name === 'string') return 'text';
  if (type.name === 'enum') return 'select';
  return type.name === 'number' || type.name === 'boolean' ? type.name : null;
}

const isSlot = (type: PropType) =>
  type.name === 'other' && /\b(ReactNode|ReactElement|Element)\b/.test(type.value);

function emptyValue({ control, options }: Field): PropValue {
  if (control === 'select') return options[0];
  if (control === 'number') return 0;
  return control === 'boolean' ? false : '';
}
