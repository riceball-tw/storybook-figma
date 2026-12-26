import {
  CloseIcon,
  CommentAddIcon,
  EyeCloseIcon,
  EyeIcon,
  LinkBrokenIcon,
  LinkIcon,
} from '@storybook/icons';
// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { useEffect, useMemo, useState } from 'react';
import { Button, ToggleButton, useCopyButton } from 'storybook/internal/components';
import { useChannel, useStorybookApi } from 'storybook/manager-api';
import {
  type CanvasPin,
  DRAFT_ID,
  EVENTS,
  type PlacedPayload,
  type SelectedPayload,
  type StatusPayload,
  type SyncPayload,
} from './events';
import type { ThreadStore } from './threadStore';
import { countReplies } from './threads';
import { useSelectedPin, useThreads } from './usePins';

const SHORTCUT = ['alt', 'C'];

interface PinToolProps {
  addonId: string;
  panelId: string;
  store: ThreadStore;
}

export function PinTool({ addonId, panelId, store }: PinToolProps) {
  const api = useStorybookApi();
  const { anchor, token, isStale, link, select, place, clear } = useSelectedPin();
  const { threads } = useThreads(store);
  const [commenting, setCommenting] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [detached, setDetached] = useState<string[]>([]);

  const pins = useMemo(() => {
    const visible: CanvasPin[] = threads
      .filter((thread) => !hidden || thread.token === token)
      .map((thread) => ({
        id: thread.id,
        description:
          `Comment ${thread.id}: ${thread.comment}` +
          (thread.replies > 0 ? `, ${countReplies(thread.replies)}` : ''),
        anchor: thread.anchor,
        selected: thread.token === token,
        replies: thread.replies,
      }));
    if (anchor && !visible.some((pin) => pin.selected)) {
      visible.push({ id: DRAFT_ID, description: 'New comment', anchor, selected: true, replies: 0 });
    }
    return visible;
  }, [threads, hidden, token, anchor]);

  const openPanel = () => {
    api.setSelectedPanel(panelId);
    api.togglePanel(true);
  };

  const emit = useChannel(
    {
      [EVENTS.READY]: () => emit(EVENTS.SYNC, { commenting, pins } satisfies SyncPayload),
      [EVENTS.PLACED]: (placement: PlacedPayload) => {
        setCommenting(false);
        place(placement);
        openPanel();
      },
      [EVENTS.SELECTED]: ({ id }: SelectedPayload) => {
        const thread = threads.find((candidate) => candidate.id === id);
        if (thread) select(thread.token);
        openPanel();
      },
      [EVENTS.CANCELLED]: () => setCommenting(false),
      [EVENTS.STATUS]: (status: StatusPayload) => setDetached(status.detached),
    },
    [api, select, place, commenting, pins, threads],
  );

  useEffect(() => {
    emit(EVENTS.SYNC, { commenting, pins } satisfies SyncPayload);
  }, [emit, commenting, pins]);

  // Leaving the canvas (e.g. for a docs page) unmounts the tool.
  useEffect(
    () => () => emit(EVENTS.SYNC, { commenting: false, pins: [] } satisfies SyncPayload),
    [emit],
  );

  // Storybook keeps custom params when switching stories; a pin only belongs to one.
  useEffect(() => {
    if (isStale) clear();
  }, [isStale, clear]);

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
      {threads.length > 0 && (
        <ToggleButton
          padding="small"
          variant="ghost"
          pressed={hidden}
          ariaLabel="Hide comment pins"
          onClick={() => setHidden((current) => !current)}
        >
          {hidden ? <EyeCloseIcon /> : <EyeIcon />}
        </ToggleButton>
      )}
      {link && (
        <>
          <CopyPinLink key={link} href={link} />
          <Button padding="small" variant="ghost" ariaLabel="Clear selected pin" onClick={clear}>
            <CloseIcon />
          </Button>
          {pins.some((pin) => pin.selected && detached.includes(pin.id)) && (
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
