import { useEffect, useMemo, useState } from 'react';
import type { IssueTracker } from '../pins/issue';
import './builder.css';
import { Canvas, type Dragged } from './Canvas';
import { type Catalog, type DemoFile, type StoryModules, createNode, loadCatalog } from './catalog';
import { generateStory, isValidName, toName } from './code';
import { type Demo, useDemoHistory } from './history';
import { Inspector } from './Inspector';
import { Layers } from './Layers';
import { readDemo } from './readDemo';
import { createProposalLink, saveDemo, findRecentSave } from './save';
import {
  type DemoNode,
  type Place,
  childrenAt,
  cloneNode,
  findNode,
  findPlace,
  insertNode,
  moveNode,
  removeNode,
  updateNode,
} from './tree';

const WIDTHS = { Desktop: '100%', Tablet: '768px', Phone: '375px' };

interface DemoBuilderProps {
  stories: StoryModules;
  /** Where demos are saved, relative to the project. */
  directory: string;
  /** Where demos are proposed from a published Storybook. */
  tracker?: IssueTracker;
}

export function DemoBuilder(props: DemoBuilderProps) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadCatalog(props.stories, props.directory).then(setCatalog, (reason) =>
      setError(messageOf(reason)),
    );
  }, [props.stories, props.directory]);

  if (error) return <p role="alert">The builder could not start: {error}.</p>;
  if (!catalog) return <p role="status">Loading components…</p>;
  return <Editor {...props} catalog={catalog} />;
}

function Editor({ catalog, directory, tracker }: DemoBuilderProps & { catalog: Catalog }) {
  const { components } = catalog;
  const history = useDemoHistory(() => readDraft(directory, catalog));
  const { demo, change } = history;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [width, setWidth] = useState(WIDTHS.Desktop);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const selected = selectedId ? findNode(demo.nodes, selectedId) : null;
  const name = toName(demo.name);
  const file = `${directory}/${name}.stories.tsx`;
  const isReady = isValidName(name) && demo.nodes.length > 0;
  const code = useMemo(
    () => generateStory(demo.nodes, catalog, directory),
    [demo.nodes, catalog, directory],
  );

  useEffect(() => writeDraft(directory, demo), [directory, demo]);

  useEffect(() => {
    const savedFile = findRecentSave();
    if (!catalog.demos.some((demoFile) => demoFile.file === savedFile)) return;
    history.markSaved(savedFile!);
    setMessage({ text: `Saved to ${savedFile}`, isError: false });
    // Only when the builder starts.
  }, []);

  function setNodes(nodes: DemoNode[], edit?: string) {
    setMessage(null);
    change({ nodes }, edit);
  }

  function add(type: string, place: Place) {
    const node = createNode(components.get(type)!);
    setNodes(insertNode(demo.nodes, node, place));
    setSelectedId(node.id);
  }

  /** Into the selected container, or else after the selected component. */
  function defaultPlace(): Place {
    const slot = selected && Object.keys(selected.slots)[0];
    if (slot) {
      const parent = { id: selected.id, slot };
      return { parent, index: selected.slots[slot].length };
    }
    const place = selected && findPlace(demo.nodes, selected.id);
    return place ? { ...place, index: place.index + 1 } : { parent: null, index: demo.nodes.length };
  }

  function drop(place: Place) {
    if (!dragged) return;
    if ('type' in dragged) {
      add(dragged.type, place);
    } else {
      setNodes(moveNode(demo.nodes, dragged.id, place));
      setSelectedId(dragged.id);
    }
    setDragged(null);
  }

  function shift(node: DemoNode, by: 1 | -1) {
    const place = findPlace(demo.nodes, node.id)!;
    // Places count from before the move, so one step down is two places further.
    setNodes(moveNode(demo.nodes, node.id, { ...place, index: place.index + (by === 1 ? 2 : -1) }));
  }

  function duplicate(node: DemoNode) {
    const place = findPlace(demo.nodes, node.id)!;
    const copy = cloneNode(node);
    setNodes(insertNode(demo.nodes, copy, { ...place, index: place.index + 1 }));
    setSelectedId(copy.id);
  }

  function remove(node: DemoNode) {
    setNodes(removeNode(demo.nodes, node.id));
    setSelectedId(null);
  }

  async function open(demoFile: DemoFile) {
    try {
      const nodes = await readDemo(demoFile, catalog);
      change({ name: demoFile.name, file: demoFile.file, nodes });
      setSelectedId(null);
      setMessage(null);
    } catch (reason) {
      const text = `${demoFile.name} can only be edited as code: ${messageOf(reason)}.`;
      setMessage({ text, isError: true });
    }
  }

  async function save() {
    try {
      await saveDemo(file, { name, code, overwrite: demo.file === file });
      history.markSaved(file);
      setMessage({ text: `Saved to ${file}`, isError: false });
    } catch (reason) {
      setMessage({ text: `Not saved: ${messageOf(reason)}.`, isError: true });
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    const isTyping = (event.target as Element).matches('input, textarea, select');
    if (isTyping) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) history.redo();
      else history.undo();
    } else if (event.key === 'Escape') {
      setSelectedId(null);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
      event.preventDefault();
      remove(selected);
    }
  }

  // On the document, because deleting the focused layer moves the focus out of the builder.
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  const place = selected && findPlace(demo.nodes, selected.id);

  return (
    <div className="demo-builder">
      <header className="demo-builder__header">
        <input
          aria-label="Demo name"
          placeholder="Demo name"
          value={demo.name}
          onChange={(event) => change({ name: event.target.value }, 'name')}
        />
        <select
          aria-label="Open demo"
          value=""
          onChange={(event) => {
            const demoFile = catalog.demos.find((candidate) => candidate.file === event.target.value);
            if (demoFile) void open(demoFile);
          }}
        >
          <option value="">Open…</option>
          {catalog.demos.map((demoFile) => (
            <option key={demoFile.file} value={demoFile.file}>
              {demoFile.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            change({ name: '', file: null, nodes: [] });
            setSelectedId(null);
            setMessage(null);
          }}
        >
          New
        </button>
        <button type="button" disabled={!history.canUndo} onClick={history.undo}>
          Undo
        </button>
        <button type="button" disabled={!history.canRedo} onClick={history.redo}>
          Redo
        </button>
        <select
          aria-label="Canvas width"
          value={width}
          onChange={(event) => setWidth(event.target.value)}
        >
          {Object.entries(WIDTHS).map(([label, value]) => (
            <option key={label} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="demo-builder__spacer" />
        <CopyButton code={code} disabled={demo.nodes.length === 0} />
        {import.meta.env.DEV ? (
          <button type="button" className="demo-builder__primary" disabled={!isReady} onClick={save}>
            Save
          </button>
        ) : (
          tracker && (
            <ProposeButton
              link={isReady ? createProposalLink(tracker, file, code, demo.file === file) : null}
            />
          )
        )}
      </header>
      {message && (
        <p
          role={message.isError ? 'alert' : 'status'}
          className="demo-builder__message"
        >
          {message.text}
        </p>
      )}
      <aside className="demo-builder__side" aria-label="Components">
        <h2>Components</h2>
        <div className="demo-builder__palette">
          {[...components.keys()].map((type) => (
            <button
              key={type}
              type="button"
              draggable
              onClick={() => add(type, defaultPlace())}
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', type);
                setDragged({ type });
              }}
              onDragEnd={() => setDragged(null)}
            >
              {type}
            </button>
          ))}
        </div>
        <h2>Layers</h2>
        <Layers nodes={demo.nodes} selectedId={selectedId} onSelect={setSelectedId} />
      </aside>
      <Canvas
        nodes={demo.nodes}
        components={components}
        selectedId={selectedId}
        width={width}
        dragged={dragged}
        onSelect={setSelectedId}
        onDragStart={(value, event) => {
          event.dataTransfer.setData('text/plain', '');
          setDragged(value);
        }}
        onDragEnd={() => setDragged(null)}
        onDrop={drop}
      />
      <aside className="demo-builder__side" aria-label="Properties">
        {selected && place ? (
          <>
            <Inspector
              node={selected}
              entry={components.get(selected.type)!}
              onChange={(prop, value) =>
                setNodes(
                  updateNode(demo.nodes, selected.id, (node) => {
                    const { [prop]: _, ...rest } = node.props;
                    return { ...node, props: value === undefined ? rest : { ...node.props, [prop]: value } };
                  }),
                  `${selected.id}.${prop}`,
                )
              }
            />
            <div className="demo-builder__actions">
              <button type="button" disabled={place.index === 0} onClick={() => shift(selected, -1)}>
                Move up
              </button>
              <button
                type="button"
                disabled={place.index === childrenAt(demo.nodes, place.parent).length - 1}
                onClick={() => shift(selected, 1)}
              >
                Move down
              </button>
              <button type="button" onClick={() => duplicate(selected)}>
                Duplicate
              </button>
              <button type="button" onClick={() => remove(selected)}>
                Delete
              </button>
            </div>
          </>
        ) : (
          <p>Select a component to edit its properties.</p>
        )}
      </aside>
    </div>
  );
}

function CopyButton({ code, disabled }: { code: string; disabled: boolean }) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => void navigator.clipboard.writeText(code).then(() => setCopiedCode(code))}
    >
      {copiedCode === code ? 'Copied' : 'Copy code'}
    </button>
  );
}

function ProposeButton({ link }: { link: ReturnType<typeof createProposalLink> | null }) {
  if (!link) {
    return (
      <button type="button" className="demo-builder__primary" disabled>
        Propose
      </button>
    );
  }
  return (
    <>
      {!link.codeIncluded && <small>Copy the code, then paste it there:</small>}
      <a className="demo-builder__primary" href={link.href} target="_blank" rel="noreferrer">
        Propose
      </a>
    </>
  );
}

const draftKey = (directory: string) => `demo-builder:${directory}`;

/** Saving a file reloads the builder, and nobody likes to lose work. */
function writeDraft(directory: string, demo: Demo) {
  localStorage.setItem(draftKey(directory), JSON.stringify(demo));
}

function readDraft(directory: string, { components }: Catalog): Demo {
  const isKnown = (node: DemoNode): boolean =>
    components.has(node.type) && Object.values(node.slots).flat().every(isKnown);
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(directory)) ?? '') as Demo;
    if (draft.nodes.every(isKnown)) return draft;
  } catch {
    // No draft, or one from an older version.
  }
  return { name: '', file: null, nodes: [] };
}

const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
