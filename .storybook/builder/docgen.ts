import { getService } from 'storybook/preview-api';

export interface Docgen {
  exportName: string;
  props: { name: string; required: boolean; type: PropType; defaultValue?: string }[];
}

export type PropType =
  | { name: 'string' | 'number' | 'boolean' }
  | { name: 'enum'; value: (string | number)[] }
  | { name: 'other'; value: string };

interface DocgenPayload {
  name: string;
  reactComponentMeta?: { exportName?: string };
  argTypes?: Record<
    string,
    {
      name: string;
      type?: PropType & { required?: boolean };
      table?: { defaultValue?: { summary?: string } };
    }
  >;
}

interface DocgenService {
  queries: { docgen: { loaded(input: { id: string }): Promise<DocgenPayload | undefined> } };
}

/**
 * Props of a component, as Storybook reads them from its types.
 *
 * Storybook marks this service as internal, so an upgrade may change it. Everything that depends on
 * it is in this file.
 */
export async function loadDocgen(componentId: string): Promise<Docgen | null> {
  const service = getService<DocgenService>('core/docgen', { internal: true });
  const payload = await service.queries.docgen.loaded({ id: componentId });
  if (!payload?.argTypes) return null;
  return {
    exportName: payload.reactComponentMeta?.exportName ?? payload.name,
    props: Object.values(payload.argTypes).flatMap(({ name, type, table }) =>
      type
        ? [
            {
              name,
              type,
              required: type.required ?? false,
              defaultValue: table?.defaultValue?.summary?.replace(/^'(.*)'$/, '$1'),
            },
          ]
        : [],
    ),
  };
}
