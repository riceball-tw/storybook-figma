import { CloseIcon, CommentAddIcon, LinkBrokenIcon, LinkIcon } from '@storybook/icons';
// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { useEffect, useState } from 'react';
import { Button, ToggleButton, useCopyButton } from 'storybook/internal/components';
import { useChannel, useStorybookApi } from 'storybook/manager-api';
import { EVENTS, type PlacedPayload, type StatusPayload, type SyncPayload } from './events';
import { usePin } from './usePin';

const SHORTCUT = ['alt', 'C'];

export function PinTool({ addonId, panelId }: { addonId: string; panelId: string }) {
  const api = useStorybookApi();
  const { anchor, isStale, link, place, remove } = usePin();
  const [commenting, setCommenting] = useState(false);
  const [detached, setDetached] = useState(false);

  const emit = useChannel(
    {
      [EVENTS.READY]: () => emit(EVENTS.SYNC, { commenting, anchor } satisfies SyncPayload),
      [EVENTS.PLACED]: (placement: PlacedPayload) => {
        setCommenting(false);
        place(placement);
        api.setSelectedPanel(panelId);
        api.togglePanel(true);
      },
      [EVENTS.CANCELLED]: () => setCommenting(false),
      [EVENTS.STATUS]: (status: StatusPayload) => setDetached(status.detached),
    },
    [api, place, commenting, anchor],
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
    if (isStale) remove();
  }, [isStale, remove]);

  useEffect(() => {
    api.setAddonShortcut(addonId, {
      label: 'Add comment pin',
      defaultShortcut: SHORTCUT,
      actionName: 'toggleCommenting',
      showInMenu: false,
      action: () => setCommenting((current) => !current),
    });
  }, [api, addonId]);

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
      {link && (
        <>
          <CopyPinLink key={link} href={link} />
          <Button padding="small" variant="ghost" ariaLabel="Remove pin" onClick={remove}>
            <CloseIcon />
          </Button>
          {detached && (
            <span
              role="status"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
            >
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
