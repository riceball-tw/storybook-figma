import type { Anchor } from './anchor';
import { type IssueTracker, readIssueContent, repositoryUrl } from './issue';

/** An open issue that points at a place in a story. */
export interface Thread {
  id: string;
  comment: string;
  author: string;
  createdAt: string;
  replies: number;
  url: string;
  anchor: Anchor;
  /** The `pin` URL param that selects this thread. */
  token: string;
}

type Issue = Pick<Thread, 'id' | 'author' | 'createdAt' | 'replies' | 'url'> & {
  title: string;
  body: string | null;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

/** Reads without signing in, which works for public repositories only. */
export async function fetchThreads(tracker: IssueTracker): Promise<Thread[]> {
  const threads: Thread[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { issues, isLast } = await fetchPage(tracker, page);
    for (const { title, body, ...issue } of issues) {
      const content = readIssueContent({ title, body: body ?? '' });
      if (content) threads.push({ ...issue, ...content });
    }
    if (isLast) break;
  }
  return threads;
}

async function fetchPage({ provider, repository }: IssueTracker, page: number) {
  const { origin, hostname, pathname } = new URL(repositoryUrl(repository));
  const paging = `per_page=${PAGE_SIZE}&page=${page}`;

  if (provider === 'gitlab') {
    const project = encodeURIComponent(pathname.slice(1));
    const items = await getJson<GitLabIssue[]>(
      `${origin}/api/v4/projects/${project}/issues?state=opened&${paging}`,
    );
    return { issues: items.map(fromGitLab), isLast: items.length < PAGE_SIZE };
  }

  const api = hostname === 'github.com' ? 'https://api.github.com' : `${origin}/api/v3`;
  const items = await getJson<GitHubIssue[]>(`${api}/repos${pathname}/issues?state=open&${paging}`);
  // GitHub lists pull requests as issues.
  const issues = items.filter((item) => !item.pull_request).map(fromGitHub);
  return { issues, isLast: items.length < PAGE_SIZE };
}

interface GitHubIssue {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  user: { login: string } | null;
  created_at: string;
  comments: number;
  pull_request?: unknown;
}

const fromGitHub = (issue: GitHubIssue): Issue => ({
  id: String(issue.number),
  title: issue.title,
  body: issue.body,
  url: issue.html_url,
  author: issue.user?.login ?? 'ghost',
  createdAt: issue.created_at,
  replies: issue.comments,
});

interface GitLabIssue {
  iid: number;
  title: string;
  description: string | null;
  web_url: string;
  author: { username: string };
  created_at: string;
  user_notes_count: number;
}

const fromGitLab = (issue: GitLabIssue): Issue => ({
  id: String(issue.iid),
  title: issue.title,
  body: issue.description,
  url: issue.web_url,
  author: issue.author.username,
  createdAt: issue.created_at,
  replies: issue.user_notes_count,
});

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' }).catch(() => {
    throw new Error('the server could not be reached');
  });
  if (response.ok) return response.json();
  if (response.status === 403 || response.status === 429) {
    throw new Error('too many requests, try again later');
  }
  if (response.status === 401 || response.status === 404) {
    throw new Error('the repository does not exist or is private');
  }
  throw new Error(`the server answered with ${response.status}`);
}
