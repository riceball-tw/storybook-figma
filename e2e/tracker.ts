import type { Page } from '@playwright/test';
import type { IssueTracker } from '../packages/storybook-addon-issue-comments/src/issue.ts';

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
  /** Defaults to the number of replies. */
  comments?: number;
  replies?: { author: string; text: string }[];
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
    window.ISSUE_COMMENTS = { tracker: value };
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

/** Replies are only served one by one, as in the real APIs. Returns the requests that were made. */
export async function useReplies(page: Page, tracker: IssueTracker, issues: FakeIssue[]) {
  const requested: number[] = [];
  const repliesOf = (number: number) => {
    requested.push(number);
    return issues.find((issue) => issue.number === number)?.replies ?? [];
  };
  const headers = { 'access-control-allow-origin': '*' };
  const createdAt = '2026-12-26T10:00:00Z';

  if (tracker.provider === 'github') {
    await page.context().route(/\/issues\/\d+\/comments\?/, (route) =>
      route.fulfill({
        headers,
        json: repliesOf(Number(route.request().url().match(/issues\/(\d+)/)![1])).map(
          ({ author, text }, id) => ({ id, body: text, user: { login: author }, created_at: createdAt }),
        ),
      }),
    );
  } else {
    // One reply per page, to cover paging.
    await page.context().route('https://gitlab.test/api/graphql', (route) => {
      const { project, issue, after } = route.request().postDataJSON().variables;
      if (project !== 'tools/group/repo') return route.fulfill({ headers, json: { data: { project: null } } });
      const index = Number(after ?? 0);
      const replies = repliesOf(Number(issue));
      const nodes = replies.slice(index, index + 1).map(({ author, text }) => ({
        id: `gid://gitlab/Note/${index}`,
        body: text,
        createdAt,
        author: { username: author },
      }));
      const pageInfo = { hasNextPage: index + 1 < replies.length, endCursor: String(index + 1) };
      return route.fulfill({ headers, json: { data: { project: { issue: { notes: { nodes, pageInfo } } } } } });
    });
  }
  return requested;
}

const asGitHub = (issue: FakeIssue) => ({
  number: issue.number,
  title: issue.title,
  body: issue.body,
  html_url: `https://github.test/org/repo/issues/${issue.number}`,
  user: { login: 'alice' },
  created_at: '2026-12-25T10:00:00Z',
  comments: issue.comments ?? issue.replies?.length ?? 0,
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
  user_notes_count: issue.comments ?? issue.replies?.length ?? 0,
});
