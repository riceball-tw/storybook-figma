import type { IssueTracker } from './issue';
import { type Thread, fetchThreads } from './threads';

/** GitHub allows 60 anonymous requests per hour, shared by everyone on the same network. */
const MIN_REFRESH_INTERVAL = 2 * 60_000;

export interface ThreadState {
  threads: Thread[];
  loading: boolean;
  /** The first load has finished, successfully or not. */
  settled: boolean;
  error: string | null;
}

export type ThreadStore = ReturnType<typeof createThreadStore>;

/** Shared by the toolbar, the panel and the panel's title. */
export function createThreadStore(tracker?: IssueTracker) {
  let state: ThreadState = { threads: [], loading: false, settled: !tracker, error: null };
  let refreshedAt = 0;
  let issueOpened = false;
  const listeners = new Set<() => void>();

  function update(changes: Partial<ThreadState>) {
    state = { ...state, ...changes };
    listeners.forEach((listener) => listener());
  }

  async function refresh() {
    if (!tracker || state.loading) return;
    refreshedAt = Date.now();
    update({ loading: true });
    try {
      update({ threads: await fetchThreads(tracker), error: null });
    } catch (error) {
      update({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      update({ loading: false, settled: true });
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState !== 'visible') return;
    if (!issueOpened && Date.now() - refreshedAt < MIN_REFRESH_INTERVAL) return;
    issueOpened = false;
    void refresh();
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    /** Someone is about to submit an issue, so look for it as soon as they come back. */
    expectNewThread() {
      issueOpened = true;
    },
    start() {
      document.addEventListener('visibilitychange', onVisibilityChange);
      void refresh();
    },
  };
}
