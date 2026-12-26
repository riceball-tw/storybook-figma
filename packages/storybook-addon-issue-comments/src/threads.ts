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
  id: string;
  author: string;
  createdAt: string;
  text: string;
  /** Written by the job that fixes comments. */
  fromAgent: boolean;
  fromTeam?: boolean;
}

type Issue = Pick<Thread, 'id' | 'author' | 'createdAt' | 'replies' | 'url' | 'fromTeam'> & {
  title: string;
  body: string | null;
};

/** Marks replies of the job that fixes comments. Invisible in GitLab. */
export const AGENT_MARK = '<!-- storybook-addon-issue-comments -->';

const readReplyText = (body: string) => ({
  text: body.replace(AGENT_MARK, '').trim(),
  fromAgent: body.includes(AGENT_MARK),
});

export const countReplies = (count: number) => `${count} ${count === 1 ? 'reply' : 'replies'}`;

const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const MAX_MEMBER_PAGES = 200;

/** Without an access token, only public repositories can be read. */
export async function fetchThreads(tracker: IssueTracker, token?: string): Promise<Thread[]> {
  const api = projectApi(tracker);
  const issues =
    tracker.provider === 'gitlab'
      ? (await getPages<GitLabIssue>(`${api}/issues?state=opened`, token))
          // Not even everyone in the project may read these, and comments can get published.
          .filter((issue) => !issue.confidential)
          .map(fromGitLab)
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
  if (tracker.provider === 'gitlab') return fetchGitLabReplies(tracker, threadId, token);

  const url = `${projectApi(tracker)}/issues/${threadId}/comments?`;
  const comments = await getPages<GitHubComment>(url, token);
  return comments.map((comment) => ({
    id: String(comment.id),
    author: comment.user?.login ?? 'ghost',
    createdAt: comment.created_at,
    ...readReplyText(comment.body),
    fromTeam: isTeam(comment.author_association),
  }));
}

const GITLAB_NOTES = `query ($project: ID!, $issue: String!, $after: String) {
  project(fullPath: $project) {
    issue(iid: $issue) {
      notes(filter: ONLY_COMMENTS, first: ${PAGE_SIZE}, after: $after) {
        nodes { id body createdAt internal author { username } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}`;

/** Through GraphQL, because the REST API needs an access token for this, even in public projects. */
async function fetchGitLabReplies(
  { repository }: IssueTracker,
  issue: string,
  token?: string,
): Promise<Reply[]> {
  const { origin, pathname } = new URL(repositoryUrl(repository));
  const replies: Reply[] = [];
  let after: string | null = null;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const variables = { project: pathname.slice(1), issue, after };
    const response: GitLabNotes = await getJson(`${origin}/api/graphql`, token, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: GITLAB_NOTES, variables }),
    });
    const notes = response.data?.project?.issue?.notes;
    if (!notes) throw new Error('the issue does not exist or is private');
    replies.push(
      ...notes.nodes.filter((note) => !note.internal).map(({ id, author, createdAt, body }) => ({
        id,
        author: author?.username ?? 'ghost',
        createdAt,
        ...readReplyText(body),
      })),
    );
    if (!notes.pageInfo.hasNextPage) break;
    after = notes.pageInfo.endCursor;
  }
  return replies;
}

/** Usernames of everyone in a GitLab project, including through its groups. */
export async function fetchMembers(tracker: IssueTracker, token?: string): Promise<Set<string>> {
  const members = await getPages<{ username: string }>(
    `${projectApi(tracker)}/members/all?`,
    token,
    // Includes all members of the groups above, which can be a whole company.
    MAX_MEMBER_PAGES,
  );
  return new Set(members.map((member) => member.username));
}

export function projectApi({ provider, repository }: IssueTracker) {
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
  id: number;
  body: string;
  user: { login: string } | null;
  created_at: string;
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
  confidential: boolean;
}

interface GitLabNotes {
  data?: {
    project: {
      issue: {
        notes: {
          nodes: {
            id: string;
            body: string;
            createdAt: string;
            /** Only for people in the project, even if the issue is public. */
            internal: boolean;
            author: { username: string } | null;
          }[];
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
        };
      } | null;
    } | null;
  };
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

async function getPages<T>(url: string, token?: string, maxPages = MAX_PAGES): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const batch = await getJson<T[]>(`${url}&per_page=${PAGE_SIZE}&page=${page}`, token);
    items.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return items;
}

async function getJson<T>(url: string, token?: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: 'no-store',
    // GitHub and GitLab both accept this for every kind of token.
    headers: { ...init?.headers, ...(token && { authorization: `Bearer ${token}` }) },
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
