import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { IssueTracker } from './issue.ts';
import { THREADS_FILE, type ThreadsFile, repliesFile } from './source.ts';
import { fetchReplies, fetchThreads } from './threads.ts';

/** GitHub blocks clients that send too many requests at once. */
const CONCURRENCY = 5;

/** Saves all open comments with their replies, to be published with a build. */
export async function saveComments(directory: string, tracker: IssueTracker, token?: string) {
  const save = async (file: string, content: unknown) => {
    const path = join(directory, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(content));
  };

  const threads = await fetchThreads(tracker, token);
  const answered = threads.filter((thread) => thread.replies > 0);
  for (let start = 0; start < answered.length; start += CONCURRENCY) {
    await Promise.all(
      answered
        .slice(start, start + CONCURRENCY)
        .map(async ({ id }) => save(repliesFile(id), await fetchReplies(tracker, id, token))),
    );
  }
  await save(THREADS_FILE, { threads, savedAt: new Date().toISOString() } satisfies ThreadsFile);
  return threads.length;
}
