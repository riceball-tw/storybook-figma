// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { useEffect, useState } from 'react';
import { styled } from './styled.ts';
import { type IssueTracker, PROVIDER_NAMES } from './issue.ts';
import { Note } from './Note.ts';
import { openInPopup } from './popup.ts';
import type { ThreadStore } from './threadStore.ts';
import type { Reply, Thread } from './threads.ts';

const Container = styled.div(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  marginTop: 6,
  paddingLeft: 12,
  borderLeft: `1px solid ${theme.appBorderColor}`,
  fontSize: theme.typography.size.s2,
}));

const List = styled.ul({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  listStyle: 'none',
  margin: 0,
  padding: 0,
});

const Text = styled.p({ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' });

interface RepliesProps {
  thread: Thread;
  tracker: IssueTracker;
  store: ThreadStore;
}

export function Replies({ thread, tracker, store }: RepliesProps) {
  const [replies, setReplies] = useState<Reply[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A refresh brings a new `thread`. Until its replies are there, the previous ones stay.
  useEffect(() => {
    let isCurrent = true;
    store.loadReplies(thread).then(
      (loaded) => {
        if (!isCurrent) return;
        setReplies(loaded);
        setError(null);
      },
      (reason) => {
        if (isCurrent) setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [store, thread]);

  return (
    <Container>
      {replies && replies.length > 0 && (
        <List aria-label="Replies">
          {replies.map((reply) => (
            <li key={reply.id}>
              <Note>
                {reply.author} · {new Date(reply.createdAt).toLocaleDateString()}
              </Note>
              <Text>{reply.text}</Text>
            </li>
          ))}
        </List>
      )}
      {error ? (
        <Note role="alert">Could not load replies: {error}.</Note>
      ) : (
        !replies && <Note>Loading replies…</Note>
      )}
      <Note>
        <a
          href={thread.url}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => store.expectChange(openInPopup(event))}
        >
          Reply on {PROVIDER_NAMES[tracker.provider]}
        </a>
      </Note>
    </Container>
  );
}
