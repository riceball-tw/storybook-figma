// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button, EmptyTabContent, Form, useCopyButton } from 'storybook/internal/components';
import { useChannel, useStorybookApi } from 'storybook/manager-api';
import { styled } from 'storybook/theming/emotion';
import { EVENTS } from './events';
import { type PinsConfig, PROVIDER_NAMES, createIssueContent, createIssueLink } from './issue';
import { usePin } from './usePin';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const Composer = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  maxWidth: 640,
  padding: 15,
});

const Actions = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 8 });

const Note = styled.p(({ theme }) => ({
  margin: 0,
  color: theme.textMutedColor,
  fontSize: theme.typography.size.s1,
}));

export function CommentPanel({ issues }: PinsConfig) {
  const api = useStorybookApi();
  const { storyId, link } = usePin();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const textarea = useRef<HTMLTextAreaElement>(null);
  const focusRequested = useRef(false);
  const submittedStory = useRef<string | null>(null);

  const comment = drafts[storyId] ?? '';
  const setComment = (text: string) => setDrafts((current) => ({ ...current, [storyId]: text }));

  useChannel(
    {
      [EVENTS.PLACED]: () => {
        focusRequested.current = true;
        // Kept until now, in case the issue page was closed without submitting.
        if (submittedStory.current === storyId) setComment('');
        submittedStory.current = null;
      },
    },
    [storyId],
  );

  // The panel may take a few renders to open, so retry until the focus lands.
  useEffect(() => {
    if (!focusRequested.current || !textarea.current) return;
    textarea.current.focus();
    focusRequested.current = document.activeElement !== textarea.current;
  });

  if (!link) {
    return (
      <EmptyTabContent
        title="No pin selected"
        description="Use the comment button in the toolbar, then click or drag on the story."
      />
    );
  }

  // Undefined while the story index loads, which shared links run into.
  const story: ReturnType<typeof api.getCurrentStoryData> | undefined = api.getCurrentStoryData();
  if (!story) return null;

  const content = createIssueContent(comment, `${story.title} / ${story.name}`, link);
  const issue = issues && createIssueLink(issues, content);
  const isEmpty = !comment.trim();

  return (
    <Composer>
      <Form.Textarea
        ref={textarea}
        aria-label="Comment"
        placeholder="What should change here?"
        minRows={3}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      <Actions>
        {issues && issue && (
          <IssueButton
            href={isEmpty ? null : issue.href}
            onOpen={() => {
              submittedStory.current = storyId;
            }}
          >
            Create {PROVIDER_NAMES[issues.provider]} issue
          </IssueButton>
        )}
        <CopyButton key={content.body} content={content.body} disabled={isEmpty} />
      </Actions>
      {!issues && <Note>Set your repository in .storybook/pins.config.ts to create issues.</Note>}
      {issue && !issue.bodyIncluded && (
        <Note role="status">
          This comment is too long to prefill. Copy it, then paste it into the issue.
        </Note>
      )}
      {LOCAL_HOSTS.includes(window.location.hostname) && (
        <Note>The pin link points to your local Storybook, so others cannot open it.</Note>
      )}
    </Composer>
  );
}

/** A real link, so that popup blockers leave it alone. */
function IssueButton(props: { href: string | null; onOpen: () => void; children: ReactNode }) {
  if (!props.href) {
    return (
      <Button variant="solid" ariaLabel={false} disabled>
        {props.children}
      </Button>
    );
  }
  return (
    <Button variant="solid" ariaLabel={false} asChild>
      <a href={props.href} target="_blank" rel="noreferrer" onClick={props.onOpen}>
        {props.children}
      </a>
    </Button>
  );
}

function CopyButton({ content, disabled }: { content: string; disabled: boolean }) {
  const { children, buttonProps } = useCopyButton({
    children: 'Copy as Markdown',
    childrenOnCopy: 'Copied',
    content,
    ariaLabel: false,
    ariaLabelOnCopy: false,
  });
  return (
    <Button disabled={disabled} {...buttonProps}>
      {children}
    </Button>
  );
}
