import type { IncomingMessage, ServerResponse } from 'node:http';
import type { IssueTracker } from './issue.ts';
import { THREADS_FILE, type ThreadsFile, repliesFile } from './source.ts';
import { fetchReplies, fetchThreads } from './threads.ts';

const LOCAL_ADDRESSES = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Serves comments with the access of the person who runs Storybook. */
export function serveComments(
  tracker: IssueTracker,
  token: string,
  onError: (error: unknown) => void,
) {
  async function load(file: string) {
    if (file === THREADS_FILE) {
      const threads = await fetchThreads(tracker, token);
      return { threads, savedAt: null } satisfies ThreadsFile;
    }
    const [, id] = /\/(\d+)\.json$/.exec(file) ?? [];
    return id && file === repliesFile(id) ? fetchReplies(tracker, id, token) : null;
  }

  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const file = request.url?.split('?')[0].slice(1) ?? '';
    if (!file.startsWith('issue-comments/')) return next();

    // Storybook allows every website to read its responses.
    response.removeHeader('access-control-allow-origin');
    response.setHeader('content-type', 'application/json');
    response.setHeader('cache-control', 'no-store');
    const respond = (status: number, content: unknown) => {
      response.statusCode = status;
      response.end(JSON.stringify(content));
    };

    if (!isFromThisStorybook(request)) return respond(403, null);
    try {
      const content = await load(file);
      respond(content ? 200 : 404, content);
    } catch (error) {
      onError(error);
      respond(502, null);
    }
  };
}

/**
 * Comments may be private, so neither other people on the network, nor other websites that are
 * open in the same browser, can get them.
 */
function isFromThisStorybook({ headers, socket, method }: IncomingMessage) {
  const host = `http://${headers.host}`;
  return (
    method === 'GET' &&
    LOCAL_ADDRESSES.includes(socket.remoteAddress ?? '') &&
    // Another name for this machine means a tunnel, or a website that points its domain here.
    URL.canParse(host) &&
    LOCAL_HOSTS.includes(new URL(host).hostname) &&
    ['same-origin', undefined].includes(headers['sec-fetch-site'] as string | undefined)
  );
}
