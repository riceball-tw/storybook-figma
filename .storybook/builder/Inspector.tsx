import type { CatalogEntry, Field } from './catalog';
import type { DemoNode, PropValue } from './tree';

interface InspectorProps {
  node: DemoNode;
  entry: CatalogEntry;
  onChange: (name: string, value: PropValue | undefined) => void;
}

export function Inspector({ node, entry, onChange }: InspectorProps) {
  return (
    <>
      <h2>{node.type}</h2>
      {entry.fields.map((field) => (
        <label
          key={field.name}
          className={`demo-builder__field demo-builder__field--${field.control}`}
        >
          <span>{field.name === 'children' ? 'text' : field.name}</span>
          <Control
            field={field}
            value={node.props[field.name]}
            onChange={(value) => onChange(field.name, value)}
          />
        </label>
      ))}
    </>
  );
}

interface ControlProps {
  field: Field;
  value: PropValue | undefined;
  onChange: (value: PropValue | undefined) => void;
}

/** Clearing an optional property removes it, so that the component's default applies. */
function Control({ field, value, onChange }: ControlProps) {
  const { control, options, required, defaultValue } = field;
  switch (control) {
    case 'boolean':
      return (
        <input
          type="checkbox"
          checked={value === undefined ? defaultValue === 'true' : value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
      );
    case 'select':
      return (
        <select
          value={value === undefined ? '' : String(value)}
          onChange={(event) =>
            onChange(options.find((option) => String(option) === event.target.value))
          }
        >
          {!required && <option value="">{defaultValue ? `Default (${defaultValue})` : 'Not set'}</option>}
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      );
    case 'number':
      return (
        <input
          type="number"
          step="any"
          value={value === undefined ? '' : Number(value)}
          placeholder={defaultValue}
          onChange={(event) => {
            const number = event.target.valueAsNumber;
            onChange(Number.isNaN(number) ? (required ? 0 : undefined) : number);
          }}
        />
      );
    case 'text':
      return (
        <textarea
          rows={1}
          value={value === undefined ? '' : String(value)}
          placeholder={defaultValue}
          onChange={(event) => onChange(event.target.value || (required ? '' : undefined))}
        />
      );
  }
}
