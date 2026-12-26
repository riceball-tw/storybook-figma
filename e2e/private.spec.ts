import { readFile, readdir } from 'node:fs/promises';
import { type IncomingHttpHeaders, type Server, createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { serveComments } from '../packages/storybook-addon-issue-comments/src/devServer.ts';
import { saveComments } from '../packages/storybook-addon-issue-comments/src/snapshot.ts';
import { CARD, boxOf, expect, pinOn, test } from './canvas';
import { GITHUB, pinIssue, useTracker } from './tracker';

const PIN = pinOn('[data-comment-id="save"]');
const TOKEN = 'SECRET';

const servers: Server[] = [];

async function listen(server: Server) {
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

test.afterEach(() => {
  servers.splice(0).forEach((server) => server.close());
});

/** A tracker that only answers with a token, as for private repositories. */
async function startPrivateTracker(responses: Record<string, unknown>) {
  const port = await listen(
    createServer((incoming, response) => {
      const json = responses[incoming.url!.split('?')[0]];
      const isAllowed = incoming.headers.authorization === `Bearer ${TOKEN}`;
      response.writeHead(json && isAllowed ? 200 : 404);
      response.end(JSON.stringify(json ?? {}));
    }),
  );
  return `http://127.0.0.1:${port}`;
}

const github = (comments: number) => ({
  ...pinIssue(1, 'Too tight', PIN),
  html_url: '',
  user: { login: 'alice' },
  created_at: '',
  comments,
  author_association: 'MEMBER',
});

const githubResponses = {
  '/api/v3/repos/org/repo/issues': [github(1)],
  '/api/v3/repos/org/repo/issues/1/comments': [
    { id: 1, body: 'Use 12px', user: { login: 'bob' }, created_at: '', author_association: 'MEMBER' },
  ],
};

test('comments are saved without the token', async ({}, testInfo) => {
  const origin = await startPrivateTracker(githubResponses);
  const tracker = { provider: 'github', repository: `${origin}/org/repo` } as const;
  const directory = testInfo.outputPath('saved');
  await expect(saveComments(directory, tracker)).rejects.toThrow('is private');
  await saveComments(directory, tracker, TOKEN);

  const files = await readdir(directory, { recursive: true, withFileTypes: true });
  const contents = await Promise.all(
    files.filter((file) => file.isFile()).map((file) => readFile(join(file.parentPath, file.name), 'utf8')),
  );
  expect(contents).toHaveLength(2);
  expect(contents.join()).toContain('Too tight');
  expect(contents.join()).toContain('Use 12px');
  expect(contents.join()).not.toContain(TOKEN);
});

test('gitlab: confidential issues and internal notes stay private', async ({}, testInfo) => {
  const issue = (iid: number, confidential: boolean) => ({
    iid,
    title: '',
    description: pinIssue(iid, confidential ? 'Hidden issue' : 'Too tight', PIN).body,
    web_url: '',
    author: { username: 'alice' },
    created_at: '',
    user_notes_count: 2,
    confidential,
  });
  const note = (body: string, internal: boolean) => ({
    id: body,
    body,
    internal,
    createdAt: '',
    author: { username: 'bob' },
  });
  const nodes = [note('Use 12px', false), note('Hidden note', true)];
  const origin = await startPrivateTracker({
    '/api/v4/projects/group%2Frepo/issues': [issue(1, false), issue(2, true)],
    '/api/graphql': {
      data: { project: { issue: { notes: { nodes, pageInfo: { hasNextPage: false } } } } },
    },
  });
  const directory = testInfo.outputPath('saved');
  await saveComments(directory, { provider: 'gitlab', repository: `${origin}/group/repo` }, TOKEN);

  expect(await readdir(join(directory, 'issue-comments/replies'))).toEqual(['1.json']);
  const saved = await readFile(join(directory, 'issue-comments/threads.json'), 'utf8');
  expect(saved).toContain('Too tight');
  expect(saved).not.toContain('Hidden');
  const replies = await readFile(join(directory, 'issue-comments/replies/1.json'), 'utf8');
  expect(JSON.parse(replies)).toMatchObject([{ text: 'Use 12px' }]);
});

test('the dev server only gives comments to its own page', async () => {
  const origin = await startPrivateTracker(githubResponses);
  const handler = serveComments(
    { provider: 'github', repository: `${origin}/org/repo` },
    TOKEN,
    () => {},
  );
  const port = await listen(
    createServer((incoming, response) => {
      // As Storybook does.
      response.setHeader('access-control-allow-origin', '*');
      void handler(incoming, response, () => response.end('next'));
    }),
  );
  const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
    new Promise<{ status?: number; headers: IncomingHttpHeaders; body: string }>((resolve) => {
      const outgoing = request({ port, host: '127.0.0.1', path, headers, method }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
      });
      outgoing.end();
    });

  const threads = '/issue-comments/threads.json';
  const allowed = await get(threads, { 'sec-fetch-site': 'same-origin', host: `localhost:${port}` });
  expect(allowed.status).toBe(200);
  expect(allowed.body).toContain('Too tight');
  expect(allowed.body).not.toContain(TOKEN);
  expect(allowed.headers['access-control-allow-origin']).toBeUndefined();
  expect((await get('/issue-comments/replies/1.json')).body).toContain('Use 12px');

  for (const headers of [
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { host: 'evil.test' },
    { host: 'localhost.evil.test' },
  ] as Record<string, string>[]) {
    const refused = await get(threads, headers);
    expect(refused, JSON.stringify(headers)).toMatchObject({ status: 403, body: 'null' });
    expect(refused.headers['access-control-allow-origin']).toBeUndefined();
  }
  expect((await get(threads, {}, 'POST')).status).toBe(403);
  expect((await get('/issue-comments/replies/../../user.json')).status).toBe(404);
  expect((await get('/index.json')).body).toBe('next');
});

test('comments saved in a build are shown with their age', async ({ canvas, page }) => {
  const thread = {
    id: '1',
    comment: 'Too tight',
    author: 'alice',
    createdAt: '2026-12-25T10:00:00Z',
    replies: 1,
    url: 'https://github.test/org/repo/issues/1',
    token: PIN,
    anchor: { type: 'pin', storyId: CARD, selector: 'h2', x: 0.5, y: 0.5, viewport: [1280, 720] },
    args: null,
  };
  const reply = { id: '1', author: 'bob', createdAt: '2026-12-25T10:00:00Z', text: 'Use 12px' };
  // The tracker itself has nothing to show.
  await useTracker(page, GITHUB);
  await page.addInitScript(() => {
    window.ISSUE_COMMENTS!.hasFiles = true;
  });
  await page.route('**/repo/issue-comments/threads.json', (route) =>
    route.fulfill({ json: { threads: [thread], savedAt: '2026-12-26T08:00:00Z' } }),
  );
  await page.route('**/repo/issue-comments/replies/1.json', (route) => route.fulfill({ json: [reply] }));

  await canvas.open(CARD);
  await canvas.frame.getByRole('button', { name: 'Comment 1: Too tight, 1 reply' }).click();
  await expect(page.getByRole('list', { name: 'Replies' })).toContainText('Use 12px');
  await expect(page.getByText(/^Comments from .*2026/)).toBeVisible();

  const save = await boxOf(canvas.saveButton);
  await canvas.startCommenting();
  await page.mouse.click(save.x + 5, save.y + 5);
  await page.getByRole('textbox', { name: 'Comment' }).fill('Another');
  await expect(page.getByText('after the next build')).toHaveCount(0);
  await page.getByRole('link', { name: 'Create GitHub issue' }).click();
  await expect(page.getByText('after the next build')).toBeVisible();
});

test('without saved comments, those of a public repository still show up', async ({ canvas, page }) => {
  await useTracker(page, GITHUB, [pinIssue(1, 'Too tight', PIN)]);
  await page.addInitScript(() => {
    window.ISSUE_COMMENTS!.hasFiles = true;
  });
  await canvas.open(CARD);
  await expect(canvas.pin).toHaveText(['1']);
});
