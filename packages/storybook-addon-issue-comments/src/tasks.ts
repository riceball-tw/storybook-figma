import type { Placement } from './anchor.ts';
import type { IssueTracker } from './issue.ts';
import { type Reply, type Thread, fetchMembers, fetchReplies, fetchThreads } from './threads.ts';

/** The part of Storybook's index.json that is needed here. */
export interface StoryIndex {
  entries: Record<
    string,
    { title: string; name: string; importPath: string; componentPath?: string }
  >;
}

/** A comment with everything needed to find the code it is about. */
export interface Task {
  issue: string;
  url: string;
  author: string;
  comment: string;
  replies: { author: string; text: string }[];
  /** Null if the story was renamed or removed. */
  story: { name: string; file: string; component: string | null } | null;
  storyId: string;
  /** Position of the comment, relative to the element that `selector` finds in the story. */
  pin: Placement;
  /** Append to the address of any Storybook to see the pin. */
  path: string;
}

/**
 * Anyone can open issues in a public repository, so comments and replies from outside the project
 * are left out: an agent would act on them.
 *
 * With `mention`, such as "@claude", only those are included in which someone asks for an answer.
 */
export async function fetchTasks(
  tracker: IssueTracker,
  index: StoryIndex,
  token?: string,
  mention?: string,
) {
  const threads = await fetchThreads(tracker, token);
  const members =
    tracker.provider === 'gitlab' && threads.length > 0 ? await fetchMembers(tracker, token) : null;
  const isTrusted = ({ author, fromTeam }: { author: string; fromTeam?: boolean }) =>
    members ? members.has(author) : fromTeam === true;

  const tasks = await Promise.all(
    threads.filter(isTrusted).map(async (thread) => {
      const replies =
        thread.replies > 0 ? await fetchReplies(tracker, thread.id, token) : [];
      const trusted = replies.filter((reply) => isTrusted(reply) || reply.fromAgent);
      if (mention && !isWaiting(thread, trusted, mention)) return [];
      return toTask(
        thread,
        replies.filter(isTrusted).map(({ author, text }) => ({ author, text })),
        index,
      );
    }),
  );
  return { tasks: tasks.flat(), skipped: threads.filter((thread) => !isTrusted(thread)).map(({ id }) => id) };
}

/**
 * Whether the last mention came after the last answer. An outsider who fakes an answer can only keep
 * an agent from starting, so there is no need to check who wrote it.
 */
function isWaiting(thread: Thread, replies: Reply[], mention: string) {
  const word = new RegExp(
    `(?<![\\w.@])${mention.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`,
    'i',
  );
  const requests = [
    word.test(thread.comment),
    ...replies.map((reply) => !reply.fromAgent && word.test(reply.text)),
  ];
  const answers = [false, ...replies.map((reply) => reply.fromAgent)];
  return requests.lastIndexOf(true) > answers.lastIndexOf(true);
}

function toTask(thread: Thread, replies: Task['replies'], index: StoryIndex): Task {
  const { storyId, ...pin } = thread.anchor;
  const entry = index.entries[storyId];
  const args = thread.args ? `&args=${encodeURIComponent(thread.args)}` : '';
  return {
    issue: thread.id,
    url: thread.url,
    author: thread.author,
    comment: thread.comment,
    replies,
    story: entry
      ? {
          name: `${entry.title} / ${entry.name}`,
          file: entry.importPath,
          component: entry.componentPath ?? null,
        }
      : null,
    storyId,
    pin,
    path: `?path=/story/${encodeURIComponent(storyId)}${args}&pin=${thread.token}`,
  };
}
