import { CloseIcon, CommentAddIcon, LinkBrokenIcon, LinkIcon } from '@storybook/icons';
// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, ToggleButton, useCopyButton } from 'storybook/internal/components';
import { addons, types, useChannel, useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { decodeAnchor, encodeAnchor } from './anchor';
import { EVENTS, type PlacedPayload, type StatusPayload, type SyncPayload } from './events';

const ADDON_ID = 'pins';
const PIN_PARAM = 'pin';
const SHORTCUT = ['alt', 'C'];

/** The URL is the source of truth for the current pin, so every pin is a shareable link. */
function PinTool() {
  const api = useStorybookApi();
  const { storyId, customQueryParams } = useStorybookState();
  const [commenting, setCommenting] = useState(false);
  const [detached, setDetached] = useState(false);

  const token = customQueryParams?.[PIN_PARAM];
  const anchor = useMemo(() => {
    const linked = decodeAnchor(token);
    return linked?.storyId === storyId ? linked : null;
  }, [token, storyId]);

  const emit = useChannel(
    {
      [EVENTS.READY]: () => emit(EVENTS.SYNC, { commenting, anchor } satisfies SyncPayload),
      [EVENTS.PLACED]: (placement: PlacedPayload) => {
        setCommenting(false);
        api.applyQueryParams({ [PIN_PARAM]: encodeAnchor({ ...placement, storyId }) });
      },
      [EVENTS.CANCELLED]: () => setCommenting(false),
      [EVENTS.STATUS]: (status: StatusPayload) => setDetached(status.detached),
    },
    [api, storyId, commenting, anchor],
  );

  const removePin = useCallback(
    () => api.applyQueryParams({ [PIN_PARAM]: null }, { replace: true }),
    [api],
  );

  useEffect(() => {
    emit(EVENTS.SYNC, { commenting, anchor } satisfies SyncPayload);
  }, [emit, commenting, anchor]);

  // Leaving the canvas (e.g. for a docs page) unmounts the tool.
  useEffect(
    () => () => emit(EVENTS.SYNC, { commenting: false, anchor: null } satisfies SyncPayload),
    [emit],
  );

  // Storybook keeps custom params when switching stories; a pin only belongs to one.
  useEffect(() => {
    if (token && storyId && !anchor) removePin();
  }, [token, storyId, anchor, removePin]);

  useEffect(() => {
    api.setAddonShortcut(ADDON_ID, {
      label: 'Add comment pin',
      defaultShortcut: SHORTCUT,
      actionName: 'toggleCommenting',
      showInMenu: false,
      action: () => setCommenting((current) => !current),
    });
  }, [api]);

  useEffect(() => {
    if (!commenting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCommenting(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [commenting]);

  return (
    <>
      <ToggleButton
        padding="small"
        variant="ghost"
        pressed={commenting}
        ariaLabel="Add comment pin"
        tooltip="Click to drop a pin, drag to mark a section"
        shortcut={SHORTCUT}
        onClick={() => setCommenting((current) => !current)}
      >
        <CommentAddIcon />
      </ToggleButton>
      {anchor && (
        <>
          <CopyPinLink
            key={token}
            href={
              api.getStoryHrefs(storyId, {
                base: 'origin',
                queryParams: { [PIN_PARAM]: encodeAnchor(anchor) },
              }).managerHref
            }
          />
          <Button padding="small" variant="ghost" ariaLabel="Remove pin" onClick={removePin}>
            <CloseIcon />
          </Button>
          {detached && (
            <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <LinkBrokenIcon /> Pinned element not found
            </span>
          )}
        </>
      )}
    </>
  );
}

function CopyPinLink({ href }: { href: string }) {
  const { children, buttonProps } = useCopyButton({
    children: 'Copy pin link',
    childrenOnCopy: 'Copied',
    content: href,
    ariaLabel: false,
    ariaLabelOnCopy: false,
  });
  return (
    <Button padding="small" variant="ghost" {...buttonProps}>
      <LinkIcon /> {children}
    </Button>
  );
}

addons.register(ADDON_ID, () => {
  addons.add(`${ADDON_ID}/tool`, {
    type: types.TOOL,
    title: 'Comment pins',
    // Composed Storybooks (refs) render on another origin without this overlay.
    match: ({ viewMode, tabId, refId }: { viewMode?: string; tabId?: string; refId?: string }) =>
      viewMode === 'story' && !tabId && !refId,
    render: () => <PinTool />,
  });
});
