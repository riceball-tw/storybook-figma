import type { Settings } from './settings.ts';
import { type Reply, type Thread, fetchReplies, fetchThreads } from './threads.ts';

/** Next to Storybook's index.html. The dev server answers these live, a build has them as files. */
export const THREADS_FILE = 'issue-comments/threads.json';
export const repliesFile = (threadId: string) => `issue-comments/replies/${threadId}.json`;

export interface ThreadsFile {
  threads: Thread[];
  /** When a build saved the comments, or null if they are live. */
  savedAt: string | null;
}

/** Where the browser gets comments from. */
export function createSource({ tracker, hasFiles }: Settings) {
  /** Without its files, Storybook can still show the comments of a public repository. */
  async function read<T>(file: string, fallback: () => Promise<T>): Promise<T> {
    if (hasFiles) {
      try {
        const response = await fetch(file, { cache: 'no-store' });
        if (response.ok) return await response.json();
      } catch {
        // Offline, or not JSON: some servers answer with a page if a file is missing.
      }
    }
    return fallback();
  }

  return {
    loadThreads: async (): Promise<ThreadsFile> =>
      tracker
        ? read(THREADS_FILE, async () => ({ threads: await fetchThreads(tracker), savedAt: null }))
        : { threads: [], savedAt: null },
    loadReplies: async ({ id, replies }: Thread): Promise<Reply[]> =>
      tracker && replies > 0 ? read(repliesFile(id), () => fetchReplies(tracker, id)) : [],
  };
}
