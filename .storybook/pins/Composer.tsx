// Storybook compiles manager files with classic JSX, which needs React in scope.
import React, { type ReactNode, type RefObject } from 'react';
import { Button, Form, useCopyButton } from 'storybook/internal/components';
import { styled } from 'storybook/theming/emotion';
import { type IssueTracker, PROVIDER_NAMES, createIssueContent, createIssueLink } from './issue';
import { Note } from './Note';
import { openInPopup } from './popup';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const Layout = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  maxWidth: 640,
  padding: 15,
});

const Actions = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 8 });

interface ComposerProps {
  tracker?: IssueTracker;
  /** Name of the story, as shown in the issue. */
  story: string;
  pinLink: string;
  comment: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (comment: string) => void;
  /** `popup` is null if the issue page opens in a tab. */
  onIssueOpened: (popup: Window | null) => void;
}

export function Composer(props: ComposerProps) {
  const { tracker, comment } = props;
  const content = createIssueContent(comment, props.story, props.pinLink);
  const issue = tracker && createIssueLink(tracker, content);
  const isEmpty = !comment.trim();

  return (
    <Layout>
      <Form.Textarea
        ref={props.textareaRef}
        aria-label="Comment"
        placeholder="What should change here?"
        minRows={3}
        value={comment}
        onChange={(event) => props.onChange(event.target.value)}
      />
      <Actions>
        {tracker && issue && (
          <IssueButton href={isEmpty ? null : issue.href} onOpen={props.onIssueOpened}>
            Create {PROVIDER_NAMES[tracker.provider]} issue
          </IssueButton>
        )}
        <CopyButton key={content.body} content={content.body} disabled={isEmpty} />
      </Actions>
      {!tracker && <Note>Set your repository in .storybook/pins.config.ts to create issues.</Note>}
      {issue && !issue.bodyIncluded && (
        <Note role="status">
          This comment is too long to prefill. Copy it, then paste it into the issue.
        </Note>
      )}
      {LOCAL_HOSTS.includes(window.location.hostname) && (
        <Note>The pin link points to your local Storybook, so others cannot open it.</Note>
      )}
    </Layout>
  );
}

interface IssueButtonProps {
  href: string | null;
  onOpen: (popup: Window | null) => void;
  children: ReactNode;
}

/** A real link, so that it also works where popups are blocked. */
function IssueButton(props: IssueButtonProps) {
  if (!props.href) {
    return (
      <Button variant="solid" ariaLabel={false} disabled>
        {props.children}
      </Button>
    );
  }
  return (
    <Button variant="solid" ariaLabel={false} asChild>
      <a
        href={props.href}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => props.onOpen(openInPopup(event))}
      >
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
