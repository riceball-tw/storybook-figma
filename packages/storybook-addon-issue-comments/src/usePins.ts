import { useMemo, useSyncExternalStore } from 'react';
import { useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { type Placement, decodeAnchor, encodeAnchor } from './anchor.ts';
import type { ThreadStore } from './threadStore.ts';

const PIN_PARAM = 'pin';

/** The URL is the source of truth for the selected pin, so every pin is a shareable link. */
export function useSelectedPin() {
  const api = useStorybookApi();
  const { storyId, customQueryParams } = useStorybookState();
  const token: string | undefined = customQueryParams?.[PIN_PARAM];

  return useMemo(() => {
    const linked = decodeAnchor(token);
    const anchor = linked?.storyId === storyId ? linked : null;
    const select = (pin: string) => api.applyQueryParams({ [PIN_PARAM]: pin });
    return {
      storyId,
      anchor,
      token: anchor && token ? token : null,
      /** The URL holds a pin that is malformed or belongs to another story. */
      isStale: Boolean(token && storyId && !anchor),
      link: anchor
        ? api.getStoryHrefs(storyId, { base: 'origin', queryParams: { [PIN_PARAM]: token } })
            .managerHref
        : null,
      select,
      place: (placement: Placement) => select(encodeAnchor({ ...placement, storyId })),
      clear: () => api.applyQueryParams({ [PIN_PARAM]: null }, { replace: true }),
    };
    // The link also carries args and globals, which are part of the custom params.
  }, [api, storyId, token, customQueryParams]);
}

export function useThreads(store: ThreadStore) {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const { storyId } = useStorybookState();
  const threads = useMemo(
    () => state.threads.filter((thread) => thread.anchor.storyId === storyId),
    [state.threads, storyId],
  );
  return { ...state, threads };
}
