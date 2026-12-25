import {
  Component,
  type DragEvent,
  type ReactNode,
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { CatalogEntry } from './catalog';
import { type Rect, dropPlaceAt, measure, nodeAt } from './dropPlace';
import type { DemoNode, Place } from './tree';

/** What is being dragged: a new component from the palette, or one already in the demo. */
export type Dragged = { type: string } | { id: string };

interface CanvasProps {
  nodes: DemoNode[];
  components: Map<string, CatalogEntry>;
  selectedId: string | null;
  width: string;
  dragged: Dragged | null;
  onSelect: (id: string | null) => void;
  onDragStart: (dragged: Dragged, event: DragEvent) => void;
  onDragEnd: () => void;
  onDrop: (place: Place) => void;
}

export function Canvas(props: CanvasProps) {
  const { nodes, components, selectedId, dragged } = props;
  const content = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{ id: string; rect: Rect } | null>(null);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [drop, setDrop] = useState<{ place: Place; line: Rect } | null>(null);

  const toSurface = useCallback((rect: Rect): Rect => {
    const origin = surface.current!.getBoundingClientRect();
    return {
      left: rect.left - origin.left,
      top: rect.top - origin.top,
      width: rect.width,
      height: rect.height,
    };
  }, []);

  const measureSelection = useCallback(() => {
    const wrapper = selectedId && content.current?.querySelector(`[data-node="${selectedId}"]`);
    setSelection(wrapper ? toSurface(measure(wrapper)) : null);
  }, [selectedId, toSurface]);

  useLayoutEffect(() => {
    measureSelection();
    setHovered(null);
  }, [measureSelection, nodes, props.width]);

  useEffect(() => {
    const observer = new ResizeObserver(measureSelection);
    observer.observe(content.current!);
    return () => observer.disconnect();
  }, [measureSelection]);

  useEffect(() => {
    if (!dragged) setDrop(null);
  }, [dragged]);

  function hover(x: number, y: number) {
    const wrapper = nodeAt(content.current!, x, y);
    setHovered(wrapper && { id: wrapper.dataset.node!, rect: toSurface(measure(wrapper)) });
  }

  return (
    <div className="demo-builder__scroll">
      <div className="demo-builder__canvas" style={{ maxWidth: props.width }}>
        <div ref={content} className="demo-builder__content">
          <Slot nodes={nodes} parent={null} components={components} />
        </div>
        {/* Covers the demo, so that its components do not react while they are arranged. */}
        <div
          ref={surface}
          className="demo-builder__surface"
          data-testid="canvas"
          onPointerMove={(event) => hover(event.clientX, event.clientY)}
          onPointerLeave={() => setHovered(null)}
          onClick={(event) =>
            props.onSelect(
              nodeAt(content.current!, event.clientX, event.clientY)?.dataset.node ?? null,
            )
          }
          onDragOver={(event) => {
            if (!dragged) return;
            event.preventDefault();
            const found = dropPlaceAt(
              content.current!,
              event.clientX,
              event.clientY,
              'id' in dragged ? dragged.id : null,
            );
            setDrop(found && { ...found, line: toSurface(found.line) });
          }}
          onDragLeave={() => setDrop(null)}
          onDrop={(event) => {
            event.preventDefault();
            if (drop) props.onDrop(drop.place);
          }}
        >
          {hovered && (
            <div
              className="demo-builder__outline"
              style={hovered.rect}
              draggable
              onDragStart={(event) => props.onDragStart({ id: hovered.id }, event)}
              onDragEnd={props.onDragEnd}
            />
          )}
          {selection && (
            <div className="demo-builder__outline demo-builder__outline--selected" style={selection} />
          )}
          {drop && <div className="demo-builder__line" style={drop.line} />}
        </div>
      </div>
    </div>
  );
}

interface SlotProps {
  nodes: DemoNode[];
  parent: { id: string; slot: string } | null;
  components: Map<string, CatalogEntry>;
}

function Slot({ nodes, parent, components }: SlotProps) {
  return (
    <span data-slot="" data-parent={parent?.id} data-slot-name={parent?.slot} style={CONTENTS}>
      {nodes.map((node) => (
        <span key={node.id} data-node={node.id} style={CONTENTS}>
          <Boundary key={JSON.stringify(node.props)} name={node.type}>
            <NodeView node={node} components={components} />
          </Boundary>
        </span>
      ))}
      {nodes.length === 0 && <span className="demo-builder__empty">Drop a component here</span>}
    </span>
  );
}

function NodeView({ node, components }: { node: DemoNode; components: SlotProps['components'] }) {
  const slots = Object.entries(node.slots).map(([slot, nodes]) => [
    slot,
    <Slot nodes={nodes} parent={{ id: node.id, slot }} components={components} />,
  ]);
  return createElement(components.get(node.type)!.component, {
    ...node.props,
    ...Object.fromEntries(slots),
  });
}

const CONTENTS = { display: 'contents' };

/** Some prop values make a component throw. Keep the rest of the demo usable. */
class Boundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <span className="demo-builder__empty">{this.props.name} cannot show these properties</span>
    );
  }
}
