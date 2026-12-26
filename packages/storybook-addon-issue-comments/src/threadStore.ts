import type { Settings } from './settings.ts';
import { createSource } from './source.ts';
import type { Reply, Thread } from './threads.ts';

/** GitHub allows 60 anonymous requests per hour, shared by everyone on the same network. */
const MIN_REFRESH_INTERVAL = 2 * 60_000;

const POPUP_CHECK_INTERVAL = 500;

export interface ThreadState {
  threads: Thread[];
  loading: boolean;
  /** The first load has finished, successfully or not. */
  settled: boolean;
  error: string | null;
  /** When a build saved the comments, or null if they are live. */
  savedAt: string | null;
}

export type ThreadStore = ReturnType<typeof createThreadStore>;

/** Shared by the toolbar, the panel and the panel's title. */
export function createThreadStore(settings: Settings) {
  const { tracker } = settings;
  const source = createSource(settings);
  let state: ThreadState = {
    threads: [],
    loading: false,
    settled: !tracker,
    error: null,
    savedAt: null,
  };
  let refreshedAt = 0;
  let changeExpected = false;
  /** The window in which someone submits an issue or a reply. */
  let popup: Window | null = null;
  let popupTimer: number | undefined;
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
      update({ ...(await source.loadThreads()), error: null });
    } catch (error) {
      update({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      update({ loading: false, settled: true });
    }
  }

  function onReturn() {
    if (document.visibilityState !== 'visible') return;
    settlePopup();
    if (!changeExpected && Date.now() - refreshedAt < MIN_REFRESH_INTERVAL) return;
    changeExpected = false;
    void refresh();
  }

  /** Coming back while the popup is open does not count: the change may still follow. */
  function settlePopup() {
    if (!popup?.closed) return;
    window.clearInterval(popupTimer);
    popup = null;
    changeExpected = true;
  }

  function checkPopup() {
    settlePopup();
    // GitLab's sign-in page detaches its window, which then only looks closed. In that case,
    // Storybook gets the focus later.
    if (!popup && document.hasFocus()) onReturn();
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
      let loading = replies.get(thread);
      if (!loading) {
        loading = source.loadReplies(thread);
        replies.set(thread, loading);
        loading.catch(() => replies.delete(thread));
      }
      return loading;
    },
    /** Someone is about to submit an issue or a reply, so refresh as soon as they are done. */
    expectChange(openedPopup: Window | null) {
      changeExpected = true;
      popup = openedPopup;
      window.clearInterval(popupTimer);
      if (popup) popupTimer = window.setInterval(checkPopup, POPUP_CHECK_INTERVAL);
    },
    start() {
      // A popup leaves Storybook visible, so only the focus tells that someone is back.
      document.addEventListener('visibilitychange', onReturn);
      window.addEventListener('focus', onReturn);
      void refresh();
    },
  };
}
