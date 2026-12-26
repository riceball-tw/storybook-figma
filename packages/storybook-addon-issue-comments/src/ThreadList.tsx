// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { useEffect, useRef } from 'react';
import { styled } from './styled.ts';
import type { IssueTracker } from './issue.ts';
import { Note } from './Note.ts';
import { Replies } from './Replies.tsx';
import type { ThreadStore } from './threadStore.ts';
import { type Thread, countReplies } from './threads.ts';

const List = styled.ul({ listStyle: 'none', margin: 0, padding: 0 });

const Item = styled.li<{ $selected: boolean }>(({ theme, $selected }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  padding: '10px 15px',
  borderBottom: `1px solid ${theme.appBorderColor}`,
  borderLeft: `3px solid ${$selected ? '#7c3aed' : 'transparent'}`,
  background: $selected ? theme.background.hoverable : 'transparent',
}));

const Comment = styled.button(({ theme }) => ({
  all: 'unset',
  cursor: 'pointer',
  color: theme.color.defaultText,
  fontSize: theme.typography.size.s2,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  '&:focus-visible': { outline: `2px solid ${theme.color.secondary}`, outlineOffset: 2 },
}));

interface ThreadListProps {
  tracker?: IssueTracker;
  store: ThreadStore;
  threads: Thread[];
  selectedToken: string | null;
  detached: string[];
  onSelect: (token: string) => void;
  onClear: () => void;
}

export function ThreadList({
  tracker,
  store,
  threads,
  selectedToken,
  detached,
  onSelect,
  onClear,
}: ThreadListProps) {
  const selectedItem = useRef<HTMLLIElement>(null);

  useEffect(() => {
    selectedItem.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedToken]);

  return (
    <List aria-label="Comments on this story">
      {threads.map((thread) => {
        const selected = thread.token === selectedToken;
        return (
          <Item key={thread.id} $selected={selected} ref={selected ? selectedItem : null}>
            <Comment
              type="button"
              aria-pressed={selected}
              onClick={() => (selected ? onClear() : onSelect(thread.token))}
            >
              {thread.comment}
            </Comment>
            <Note>
              {thread.author} · {new Date(thread.createdAt).toLocaleDateString()} ·{' '}
              <a href={thread.url} target="_blank" rel="noreferrer">
                #{thread.id}
                {thread.replies > 0 && `, ${countReplies(thread.replies)}`}
              </a>
              {detached.includes(thread.id) && ' · Pinned element not found'}
            </Note>
            {selected && tracker && <Replies thread={thread} tracker={tracker} store={store} />}
          </Item>
        );
      })}
    </List>
  );
}
