import type { Page } from '@playwright/test';
import type { IssueTracker } from '../.storybook/pins/issue';

export const GITHUB: IssueTracker = {
  provider: 'github',
  repository: 'https://github.test/org/repo',
};
export const GITLAB: IssueTracker = {
  provider: 'gitlab',
  repository: 'https://gitlab.test/tools/group/repo.git/',
};

export interface FakeIssue {
  number: number;
  title: string;
  body: string | null;
  comments?: number;
  isPullRequest?: boolean;
}

export const pinLink = (token: string) => `https://storybook.test/?path=/story/x&pin=${token}`;

/** An issue as created from the Comments panel. GitHub returns CRLF for edited issues. */
export const pinIssue = (number: number, comment: string, token: string): FakeIssue => ({
  number,
  title: `[Fixture / Card] ${comment}`,
  body: `${comment}\r\n\r\n---\r\n**Fixture / Card** · [Open pin in Storybook](<${pinLink(token)}>)\r\n`,
});

/**
 * Points Storybook at a fake server, so that tests never leave the machine. Issues are read on
 * every request; add to the array to simulate new ones.
 */
export async function useTracker(page: Page, tracker: IssueTracker, issues: FakeIssue[] = []) {
  await page.addInitScript((value) => {
    window.E2E_ISSUES = value;
  }, tracker);

  const context = page.context();
  await context.route(/\.test\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'New issue' }),
  );

  const api = {
    github: 'https://github.test/api/v3/repos/org/repo/issues?state=open&',
    gitlab: 'https://gitlab.test/api/v4/projects/tools%2Fgroup%2Frepo/issues?state=opened&',
  }[tracker.provider];
  await context.route(
    (url) => url.href.startsWith(api),
    (route) => {
      const params = new URL(route.request().url()).searchParams;
      const size = Number(params.get('per_page'));
      const start = (Number(params.get('page')) - 1) * size;
      return route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: issues
          .slice(start, start + size)
          .map((issue) => (tracker.provider === 'github' ? asGitHub(issue) : asGitLab(issue))),
      });
    },
  );
}

const asGitHub = (issue: FakeIssue) => ({
  number: issue.number,
  title: issue.title,
  body: issue.body,
  html_url: `https://github.test/org/repo/issues/${issue.number}`,
  user: { login: 'alice' },
  created_at: '2026-12-25T10:00:00Z',
  comments: issue.comments ?? 0,
  ...(issue.isPullRequest && { pull_request: {} }),
});

const asGitLab = (issue: FakeIssue) => ({
  id: issue.number + 9000,
  iid: issue.number,
  title: issue.title,
  description: issue.body,
  web_url: `https://gitlab.test/tools/group/repo/-/issues/${issue.number}`,
  author: { username: 'alice' },
  created_at: '2026-12-25T10:00:00Z',
  user_notes_count: issue.comments ?? 0,
});
