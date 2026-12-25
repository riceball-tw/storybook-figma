import type { Anchor } from './anchor.ts';
import { type IssueTracker, readIssueContent, repositoryUrl } from './issue.ts';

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
  args: string | null;
  /** Whether the author belongs to the project. GitLab does not say, see `fetchMembers`. */
  fromTeam?: boolean;
}

export interface Reply {
  author: string;
  text: string;
  fromTeam?: boolean;
}

type Issue = Pick<Thread, 'id' | 'author' | 'createdAt' | 'replies' | 'url' | 'fromTeam'> & {
  title: string;
  body: string | null;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

/** Without an access token, only public repositories can be read. */
export async function fetchThreads(tracker: IssueTracker, token?: string): Promise<Thread[]> {
  const api = projectApi(tracker);
  const issues =
    tracker.provider === 'gitlab'
      ? (await getPages<GitLabIssue>(`${api}/issues?state=opened`, token)).map(fromGitLab)
      : (await getPages<GitHubIssue>(`${api}/issues?state=open`, token))
          // GitHub lists pull requests as issues.
          .filter((issue) => !issue.pull_request)
          .map(fromGitHub);

  return issues.flatMap(({ title, body, ...issue }) => {
    const content = readIssueContent({ title, body: body ?? '' });
    return content ? [{ ...issue, ...content }] : [];
  });
}

export async function fetchReplies(
  tracker: IssueTracker,
  threadId: string,
  token?: string,
): Promise<Reply[]> {
  const issue = `${projectApi(tracker)}/issues/${threadId}`;
  if (tracker.provider === 'gitlab') {
    const notes = await getPages<GitLabNote>(`${issue}/notes?sort=asc`, token);
    return notes
      .filter((note) => !note.system)
      .map((note) => ({ author: note.author.username, text: note.body }));
  }
  const comments = await getPages<GitHubComment>(`${issue}/comments?`, token);
  return comments.map((comment) => ({
    author: comment.user?.login ?? 'ghost',
    text: comment.body,
    fromTeam: isTeam(comment.author_association),
  }));
}

/** Usernames of everyone in a GitLab project, including through its groups. */
export async function fetchMembers(tracker: IssueTracker, token?: string): Promise<Set<string>> {
  const members = await getPages<{ username: string }>(
    `${projectApi(tracker)}/members/all?`,
    token,
  );
  return new Set(members.map((member) => member.username));
}

function projectApi({ provider, repository }: IssueTracker) {
  const { origin, hostname, pathname } = new URL(repositoryUrl(repository));
  if (provider === 'gitlab') {
    return `${origin}/api/v4/projects/${encodeURIComponent(pathname.slice(1))}`;
  }
  const api = hostname === 'github.com' ? 'https://api.github.com' : `${origin}/api/v3`;
  return `${api}/repos${pathname}`;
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
  author_association: string;
}

interface GitHubComment {
  body: string;
  user: { login: string } | null;
  author_association: string;
}

const isTeam = (association: string) => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(association);

const fromGitHub = (issue: GitHubIssue): Issue => ({
  id: String(issue.number),
  title: issue.title,
  body: issue.body,
  url: issue.html_url,
  author: issue.user?.login ?? 'ghost',
  createdAt: issue.created_at,
  replies: issue.comments,
  fromTeam: isTeam(issue.author_association),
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

interface GitLabNote {
  body: string;
  author: { username: string };
  /** Activity such as "changed the description". */
  system: boolean;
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

async function getPages<T>(url: string, token?: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await getJson<T[]>(`${url}&per_page=${PAGE_SIZE}&page=${page}`, token);
    items.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return items;
}

async function getJson<T>(url: string, token?: string): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    // GitHub and GitLab both accept this for every kind of token.
    headers: token ? { authorization: `Bearer ${token}` } : {},
  }).catch(() => {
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
