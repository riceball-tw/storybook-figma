import { useMemo } from 'react';
import { useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { type Placement, decodeAnchor, encodeAnchor } from './anchor';

const PIN_PARAM = 'pin';

/** The URL is the source of truth for the current pin, so every pin is a shareable link. */
export function usePin() {
  const api = useStorybookApi();
  const { storyId, customQueryParams } = useStorybookState();
  const token: string | undefined = customQueryParams?.[PIN_PARAM];

  return useMemo(() => {
    const linked = decodeAnchor(token);
    const anchor = linked?.storyId === storyId ? linked : null;
    return {
      storyId,
      anchor,
      /** The URL holds a pin that is malformed or belongs to another story. */
      isStale: Boolean(token && storyId && !anchor),
      link: anchor
        ? api.getStoryHrefs(storyId, {
            base: 'origin',
            queryParams: { [PIN_PARAM]: encodeAnchor(anchor) },
          }).managerHref
        : null,
      place: (placement: Placement) =>
        api.applyQueryParams({ [PIN_PARAM]: encodeAnchor({ ...placement, storyId }) }),
      remove: () => api.applyQueryParams({ [PIN_PARAM]: null }, { replace: true }),
    };
    // The link also carries args and globals, which are part of the custom params.
  }, [api, storyId, token, customQueryParams]);
}
