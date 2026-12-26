import type { IssueTracker } from './issue.ts';

/** What the preset, which knows the options, hands to the manager through the page. */
export interface Settings {
  /** Without it, comments can only be copied. */
  tracker?: IssueTracker;
  /** Storybook serves the comments itself, see `source.ts`. */
  hasFiles?: boolean;
}

declare global {
  interface Window {
    ISSUE_COMMENTS?: Settings;
  }
}

/** A script for the head of the manager. */
export const settingsScript = (settings: Settings) =>
  `<script>window.ISSUE_COMMENTS ??= ${JSON.stringify(settings).replaceAll('<', '\\u003c')};</script>`;
