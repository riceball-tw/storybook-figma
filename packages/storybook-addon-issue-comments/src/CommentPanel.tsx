import { SyncIcon } from '@storybook/icons';
// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { useEffect, useRef, useState } from 'react';
import { Badge, Button, EmptyTabContent } from 'storybook/internal/components';
import { useChannel, useStorybookApi } from 'storybook/manager-api';
import { styled } from './styled.ts';
import { Composer } from './Composer.tsx';
import { EVENTS, type StatusPayload } from './events.ts';
import type { IssueTracker } from './issue.ts';
import { Note } from './Note.ts';
import { ThreadList } from './ThreadList.tsx';
import type { ThreadStore } from './threadStore.ts';
import { useSelectedPin, useThreads } from './usePins.ts';

const Footer = styled.div({ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 15px' });

export function CommentPanel({ tracker, store }: { tracker?: IssueTracker; store: ThreadStore }) {
  const api = useStorybookApi();
  const { storyId, token, link, select, clear } = useSelectedPin();
  const { threads, loading, settled, error, savedAt } = useThreads(store);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [detached, setDetached] = useState<string[]>([]);
  const [hasPlaced, setHasPlaced] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const focusRequested = useRef(false);
  const submittedStory = useRef<string | null>(null);

  const setComment = (text: string) => setDrafts((current) => ({ ...current, [storyId]: text }));

  useChannel(
    {
      [EVENTS.PLACED]: () => {
        setHasPlaced(true);
        focusRequested.current = true;
        // Kept until now, in case the issue page was closed without submitting.
        if (submittedStory.current === storyId) setComment('');
        submittedStory.current = null;
      },
      [EVENTS.STATUS]: (status: StatusPayload) => setDetached(status.detached),
    },
    [storyId],
  );

  // The panel may take a few renders to open, so retry until the focus lands.
  useEffect(() => {
    if (!focusRequested.current || !textarea.current) return;
    textarea.current.focus();
    focusRequested.current = document.activeElement !== textarea.current;
  });

  // Undefined while the story index loads, which shared links run into.
  const story: ReturnType<typeof api.getCurrentStoryData> | undefined = api.getCurrentStoryData();
  if (!story) return null;

  // A linked pin may turn out to be an existing comment once those are loaded.
  const isDraft = link && !threads.some((thread) => thread.token === token) && (settled || hasPlaced);

  return (
    <>
      {isDraft && (
        <Composer
          tracker={tracker}
          isDelayed={savedAt !== null}
          story={`${story.title} / ${story.name}`}
          pinLink={link}
          comment={drafts[storyId] ?? ''}
          textareaRef={textarea}
          onChange={setComment}
          onIssueOpened={(popup) => {
            submittedStory.current = storyId;
            store.expectChange(popup);
          }}
        />
      )}
      {!isDraft && settled && threads.length === 0 && (
        <EmptyTabContent
          title="No comments on this story"
          description="Use the comment button in the toolbar, then click or drag on the story."
        />
      )}
      <ThreadList
        tracker={tracker}
        store={store}
        threads={threads}
        selectedToken={token}
        detached={detached}
        onSelect={select}
        onClear={clear}
      />
      {tracker && (
        <Footer>
          <Button
            padding="small"
            variant="ghost"
            ariaLabel="Refresh comments"
            disabled={loading}
            onClick={() => void store.refresh()}
          >
            <SyncIcon />
          </Button>
          <Note role="status">
            {loading
              ? 'Loading comments…'
              : error
                ? `Could not load comments: ${error}.`
                : savedAt && `Comments from ${new Date(savedAt).toLocaleString()}`}
          </Note>
        </Footer>
      )}
    </>
  );
}

export function CommentPanelTitle({ store }: { store: ThreadStore }) {
  const { threads } = useThreads(store);
  return (
    <>
      Comments {threads.length > 0 && <Badge compact>{threads.length}</Badge>}
    </>
  );
}
