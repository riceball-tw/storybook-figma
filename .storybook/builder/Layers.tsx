import type { DemoNode } from './tree';

interface LayersProps {
  nodes: DemoNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function Layers({ nodes, selectedId, onSelect }: LayersProps) {
  return (
    <ul className="demo-builder__layers">
      {nodes.map((node) => (
        <li key={node.id}>
          <button
            type="button"
            aria-pressed={node.id === selectedId}
            onClick={() => onSelect(node.id)}
          >
            {node.type} <small>{summarize(node)}</small>
          </button>
          {Object.entries(node.slots).map(
            ([slot, children]) =>
              children.length > 0 && (
                <Layers key={slot} nodes={children} selectedId={selectedId} onSelect={onSelect} />
              ),
          )}
        </li>
      ))}
    </ul>
  );
}

/** The text that tells apart two components of the same type. */
const summarize = ({ props }: DemoNode) => props.children ?? props.title ?? props.label ?? '';
