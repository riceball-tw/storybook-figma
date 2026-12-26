import type { IssueTracker } from './issue';
import { type Reply, type Thread, fetchReplies, fetchThreads } from './threads';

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
  let changeExpected = false;
  /** Threads are new objects after each refresh, so replies are loaded again then. */
  const replies = new WeakMap<Thread, Promise<Reply[]>>();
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
    if (!changeExpected && Date.now() - refreshedAt < MIN_REFRESH_INTERVAL) return;
    changeExpected = false;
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
    /** Only on request, because every thread takes one of the few anonymous requests. */
    loadReplies(thread: Thread): Promise<Reply[]> {
      if (!tracker || thread.replies === 0) return Promise.resolve([]);
      let loading = replies.get(thread);
      if (!loading) {
        loading = fetchReplies(tracker, thread.id);
        replies.set(thread, loading);
        loading.catch(() => replies.delete(thread));
      }
      return loading;
    },
    /** Someone is about to submit an issue or a reply, so refresh as soon as they come back. */
    expectChange() {
      changeExpected = true;
    },
    start() {
      document.addEventListener('visibilitychange', onVisibilityChange);
      void refresh();
    },
  };
}
