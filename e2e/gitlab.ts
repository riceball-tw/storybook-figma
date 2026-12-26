import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

export const TOKEN = 'glpat-secret';

interface Note {
  id: number;
  author: string;
  body: string;
}

interface MergeRequest {
  iid: number;
  state: 'opened' | 'closed';
  web_url: string;
  source_branch: string;
  target_branch: string;
  title: string;
  description: string;
  comments: string[];
}

export type FakeGitLab = Awaited<ReturnType<typeof startGitLab>>;

/** Behaves like GitLab as far as the addon uses it, with a real git server. */
export async function startGitLab(directory: string) {
  const issues: { iid: number; author: string; description: string; notes: Note[] }[] = [];
  const mergeRequests: MergeRequest[] = [];
  const uploads: Buffer[] = [];
  const members = ['alice', 'bot'];
  let lastId = 0;

  const repository = join(directory, 'group/repo.git');
  mkdirSync(repository, { recursive: true });
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', repository]);
  execFileSync('git', ['-C', repository, 'config', 'http.receivepack', 'true']);

  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, 'http://gitlab.test');
    if (url.pathname.startsWith('/group/repo.git/')) return serveGit(request, response, directory, url);

    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const content = Buffer.concat(chunks);
    const isJson = request.headers['content-type']?.includes('json');
    const body = isJson && content.length > 0 ? JSON.parse(content.toString()) : {};
    const respond = (json: unknown, status = 200) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(json));
    };
    if (request.headers.authorization !== `Bearer ${TOKEN}`) return respond({}, 401);

    if (url.pathname === '/api/graphql') {
      const issue = issues.find(({ iid }) => String(iid) === body.variables.issue)!;
      const nodes = issue.notes.map(({ author, ...note }) => ({ ...note, author: { username: author } }));
      const notes = { nodes, pageInfo: { hasNextPage: false } };
      return respond({ data: { project: { issue: { notes } } } });
    }

    const path = url.pathname.replace('/api/v4/projects/group%2Frepo', '');
    const [, kind, iid, , noteId] = path.split('/');
    switch (`${request.method} ${path.replace(/\d+/g, ':id')}`) {
      case 'GET /issues':
        return respond(
          issues.map(({ notes, author, ...issue }) => ({
            ...issue,
            title: 'Title',
            web_url: '',
            author: { username: author },
            created_at: '',
            user_notes_count: notes.length,
          })),
        );
      case 'GET /members/all': {
        const page = Number(url.searchParams.get('page'));
        const all = members.map((username) => ({ username }));
        return respond(all.slice((page - 1) * 100, page * 100));
      }
      case 'POST /issues/:id/notes': {
        const note = { id: ++lastId, author: 'bot', body: body.body };
        issues.find((issue) => String(issue.iid) === iid)!.notes.push(note);
        return respond(note, 201);
      }
      case 'PUT /issues/:id/notes/:id': {
        const note = issues
          .find((issue) => String(issue.iid) === iid)!
          .notes.find(({ id }) => String(id) === noteId)!;
        note.body = body.body;
        return respond(note);
      }
      case 'GET /merge_requests':
        return respond(
          mergeRequests.filter(
            ({ state, source_branch }) =>
              state === url.searchParams.get('state') &&
              source_branch === url.searchParams.get('source_branch'),
          ),
        );
      case 'POST /merge_requests': {
        const id = mergeRequests.length + 1;
        const web_url = `https://gitlab.test/group/repo/-/merge_requests/${id}`;
        mergeRequests.push({ ...body, iid: id, state: 'opened', web_url, comments: [] });
        return respond(mergeRequests.at(-1), 201);
      }
      case 'POST /merge_requests/:id/notes':
        mergeRequests.find((mergeRequest) => String(mergeRequest.iid) === iid)!.comments.push(body.body);
        return respond({}, 201);
      case 'POST /uploads':
        uploads.push(content);
        return respond({ markdown: `![](/uploads/${uploads.length}.png)` }, 201);
      default:
        return respond({ message: `not part of the fake: ${request.method} ${kind}` }, 404);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/group/repo`,
    issues,
    mergeRequests,
    uploads,
    members,
    git: (...args: string[]) =>
      execFileSync('git', ['-C', repository, ...args], { encoding: 'utf8' }).trim(),
    repository,
    say(iid: number, author: string, body: string) {
      issues.find((issue) => issue.iid === iid)!.notes.push({ id: ++lastId, author, body });
    },
    close: () => server.close(),
  };
}

function serveGit(request: IncomingMessage, response: ServerResponse, root: string, url: URL) {
  const login = `Basic ${btoa(`oauth2:${TOKEN}`)}`;
  if (request.headers.authorization !== login) {
    response.writeHead(401, { 'www-authenticate': 'Basic' }).end();
    return;
  }
  const backend = spawn('git', ['http-backend'], {
    env: {
      ...process.env,
      GIT_PROJECT_ROOT: root,
      GIT_HTTP_EXPORT_ALL: '1',
      REMOTE_USER: 'bot',
      REQUEST_METHOD: request.method,
      PATH_INFO: url.pathname,
      QUERY_STRING: url.search.slice(1),
      CONTENT_TYPE: request.headers['content-type'] ?? '',
      HTTP_CONTENT_ENCODING: request.headers['content-encoding'] ?? '',
      GIT_PROTOCOL: String(request.headers['git-protocol'] ?? ''),
    },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  request.pipe(backend.stdin);
  const chunks: Buffer[] = [];
  backend.stdout.on('data', (chunk) => chunks.push(chunk));
  backend.on('close', () => {
    const output = Buffer.concat(chunks);
    const end = output.indexOf('\r\n\r\n');
    const headers = output.subarray(0, end).toString().split('\r\n').map((line) => line.split(': '));
    const status = headers.find(([name]) => name === 'Status')?.[1] ?? '200';
    response.writeHead(
      Number.parseInt(status, 10),
      Object.fromEntries(headers.filter(([name]) => name !== 'Status')),
    );
    response.end(output.subarray(end + 4));
  });
}
