export interface IssueTracker {
  provider: 'github' | 'gitlab';
  /** Web address of the repository. Self-hosted servers work too. */
  repository: string;
}

export interface PinsConfig {
  /** Where comments are created. Without it, comments can only be copied. */
  issues?: IssueTracker;
}

export interface IssueContent {
  title: string;
  body: string;
}

export const PROVIDER_NAMES = { github: 'GitHub', gitlab: 'GitLab' } as const;

/** Above about 4 KB, GitHub's login redirect fails with a 500 at some lengths. */
const MAX_URL_LENGTH = 4000;

const MAX_SUMMARY_LENGTH = 80;

/** The pin link in the body is what ties an issue to its place in Storybook. */
export function createIssueContent(comment: string, story: string, pinLink: string): IssueContent {
  const text = comment.trim();
  const summary = [...text.split('\n')[0]];
  const title =
    summary.length > MAX_SUMMARY_LENGTH
      ? `${summary.slice(0, MAX_SUMMARY_LENGTH).join('').trimEnd()}…`
      : summary.join('');
  return {
    title: `[${story}] ${title}`,
    // Angle brackets, because story args may put parentheses in the link.
    body: `${text}\n\n---\n**${story}** · [Open pin in Storybook](<${pinLink}>)\n`,
  };
}

/** A link to the prefilled "new issue" page. The body is left out if it does not fit. */
export function createIssueLink(tracker: IssueTracker, { title, body }: IssueContent) {
  const href = newIssueUrl(tracker, { title, body });
  return href.length <= MAX_URL_LENGTH
    ? { href, bodyIncluded: true }
    : { href: newIssueUrl(tracker, { title }), bodyIncluded: false };
}

function newIssueUrl({ provider, repository }: IssueTracker, content: Partial<IssueContent>) {
  const base = repository.replace(/\/+$/, '').replace(/\.git$/, '');
  const [path, titleParam, bodyParam] =
    provider === 'gitlab'
      ? ['/-/issues/new', 'issue[title]', 'issue[description]']
      : ['/issues/new', 'title', 'body'];

  const params = new URLSearchParams();
  if (content.title) params.set(titleParam, content.title);
  if (content.body) params.set(bodyParam, content.body);
  return `${base}${path}?${params}`;
}
