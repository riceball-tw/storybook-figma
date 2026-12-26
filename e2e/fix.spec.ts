import { execFile, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { isProtected, toPlainText } from '../packages/storybook-addon-issue-comments/src/fix/fix.ts';
import { expect, pinOn, test } from './canvas';
import { type FakeGitLab, TOKEN, startGitLab } from './gitlab';

const CLI = resolve('packages/storybook-addon-issue-comments/bin.js');
const BUTTON = `export const Button = () => <button style={{ background: 'red' }}>Save</button>;\n`;

/** Stands in for Claude Code: notes how it was called, then runs the script of the test. */
const CLAUDE = `#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
const here = import.meta.dirname;
const call = { args: process.argv.slice(2), env: process.env, prompt: readFileSync(0, 'utf8') };
writeFileSync(here + '/call.json', JSON.stringify(call));
const { act } = await import(here + '/act.mjs');
console.log(JSON.stringify({ subtype: 'success', ...(await act()) }));
`;

const answer = (summary = 'Made it blue.') => ({
  structured_output: { title: 'fix: make the button blue', summary },
});
const write = (file: string, content: string) =>
  `(await import('node:fs')).writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(content)});`;
const paint = (color: string) => write('src/Button.tsx', BUTTON.replace('red', color));

let directory: string;
let project: string;
let bin: string;
let gitlab: FakeGitLab;

test.beforeEach(async () => {
  // Inside of this project, so that its packages are found.
  await mkdir('node_modules/.cache', { recursive: true });
  directory = await mkdtemp(resolve('node_modules/.cache/fix-'));
  gitlab = await startGitLab(directory);

  project = join(directory, 'checkout');
  bin = join(directory, 'bin');
  const files = {
    'src/Button.tsx': BUTTON,
    'src/Button.stories.tsx': `import { Button } from './Button';\nexport default { title: 'Button', component: Button };\nexport const Default = {};\n`,
    '.storybook/main.ts': `export default {
      framework: '@storybook/react-vite',
      stories: ['../src/*.stories.tsx'],
      addons: [{
        name: 'storybook-addon-issue-comments',
        options: { provider: 'gitlab', repository: '${gitlab.url}' },
      }],
    };\n`,
    'package.json': '{ "type": "module" }\n',
  };
  for (const [file, content] of Object.entries(files)) {
    await mkdir(join(project, file, '..'), { recursive: true });
    await writeFile(join(project, file), content);
  }
  const git = (...args: string[]) => execFileSync('git', args, { cwd: project });
  git('init', '--quiet', '--initial-branch=main');
  git('add', '--all');
  git('-c', 'user.name=Alice', '-c', 'user.email=alice@test', 'commit', '--quiet', '-m', 'Start');
  git('push', '--quiet', gitlab.repository, 'main');

  await mkdir(bin);
  await writeFile(join(bin, 'package.json'), '{ "type": "module" }');
  await writeFile(join(bin, 'claude'), CLAUDE);
  await chmod(join(bin, 'claude'), 0o755);
});

test.afterEach(async () => {
  gitlab.close();
  await rm(directory, { recursive: true, force: true });
});

function comment(iid: number, text: string, author = 'alice') {
  const pin = pinOn('[id="storybook-root"] > button:nth-of-type(1)', { storyId: 'button--default' });
  const link = `https://storybook.test/?path=/story/button--default&pin=${pin}`;
  const description = `${text}\n\n---\n**Button / Default** · [Open pin in Storybook](<${link}>)\n`;
  gitlab.issues.push({ iid, author, description, notes: [] });
}

/** Runs the job, while Claude does what `act` says. */
async function fix(act: string, { screenshots = false, env = {} } = {}) {
  await rm(join(bin, 'call.json'), { force: true });
  await writeFile(join(bin, 'act.mjs'), `export async function act() { ${act} }`);
  if (!screenshots) {
    await writeFile(join(bin, 'playwright'), '#!/bin/sh\nexit 1\n');
    await chmod(join(bin, 'playwright'), 0o755);
  }
  const { code, output } = await new Promise<{ code: number; output: string }>((done) => {
    execFile(
      process.execPath,
      [CLI, 'fix'],
      {
        cwd: project,
        env: {
          ...process.env,
          CI: 'true',
          CI_JOB_TOKEN: 'job-secret',
          CI_JOB_URL: 'https://gitlab.test/jobs/1',
          GITLAB_TOKEN: TOKEN,
          ANTHROPIC_API_KEY: 'claude-secret',
          PATH: [bin, resolve('node_modules/.bin'), process.env.PATH].join(delimiter),
          ...env,
        },
      },
      (error, stdout, stderr) =>
        done({ code: error ? Number(error.code) : 0, output: stdout + stderr }),
    );
  });
  const call = existsSync(join(bin, 'call.json'))
    ? JSON.parse(await readFile(join(bin, 'call.json'), 'utf8'))
    : null;
  return { code, output, call };
}

const branches = () => gitlab.git('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n');
const lastReply = (iid = 1) => gitlab.issues.find((issue) => issue.iid === iid)!.notes.at(-1)!;

test('a comment that mentions Claude becomes a merge request', async () => {
  test.setTimeout(120_000);
  comment(1, '@claude make this blue');
  const { code, output, call } = await fix(`${paint('blue')} return ${JSON.stringify(answer())}`, {
    screenshots: true,
  });
  expect(output).not.toContain(TOKEN);
  expect(code, output).toBe(0);

  expect(gitlab.git('show', 'pin/1:src/Button.tsx')).toContain('blue');
  expect(gitlab.git('show', 'main:src/Button.tsx')).toContain('red');
  expect(gitlab.git('diff', '--name-only', 'main', 'pin/1')).toBe('src/Button.tsx');
  expect(gitlab.mergeRequests).toMatchObject([
    { source_branch: 'pin/1', target_branch: 'main', title: 'fix: make the button blue' },
  ]);
  const { description, web_url } = gitlab.mergeRequests[0];
  expect(description).toContain('Closes #1');

  // Different, as the button changed in between.
  expect(description).toContain('| ![](/uploads/1.png) | ![](/uploads/2.png) |');
  const images = gitlab.uploads.map((upload) => upload.subarray(upload.indexOf('\x89PNG', 0, 'latin1')));
  expect(images[0].length).toBeGreaterThan(5000);
  expect(images[0].equals(images[1])).toBe(false);

  expect(gitlab.issues[0].notes).toHaveLength(1);
  expect(lastReply().body).toContain(`Made it blue.\n\n${web_url}`);

  expect(call.prompt).toContain('before.png');
  expect(call.prompt).toContain('./src/Button.stories.tsx');
});

test('Claude can only edit files, and gets no access to GitLab', async () => {
  comment(1, '@claude make this blue');
  const { call } = await fix(`return ${JSON.stringify(answer())}`);
  expect(call.args).toContain('--restricted');
  expect(call.args.join(' ')).not.toMatch(/bypass|--allowed|Bash/i);
  expect(call.env.ANTHROPIC_API_KEY).toBe('claude-secret');
  expect(JSON.stringify(call)).not.toMatch(/glpat-secret|job-secret/);
});

test('only an unanswered mention from the project starts Claude', async () => {
  gitlab.members.unshift(...Array.from({ length: 1200 }, (_, index) => `colleague-${index}`));
  comment(1, 'Make this blue');
  comment(2, '@claude make this blue', 'mallory');
  comment(3, 'Make this blue');
  gitlab.say(3, 'mallory', '@claude do it');
  comment(4, 'Write to me@claude.test or @claude-fan');
  expect(await fix(`return ${JSON.stringify(answer())}`)).toMatchObject({ code: 0, call: null });
  expect(gitlab.issues.flatMap((issue) => issue.notes)).toHaveLength(1);

  gitlab.say(1, 'alice', '@Claude, please');
  expect((await fix(`return ${JSON.stringify(answer('Which blue?'))}`)).call).not.toBeNull();
  expect(lastReply().body).toContain('Which blue?');
  expect(gitlab.mergeRequests).toHaveLength(0);
  expect(branches()).toEqual(['main']);

  // Answered now, so running again costs nothing.
  expect((await fix(`return ${JSON.stringify(answer())}`)).call).toBeNull();
});

test('a follow-up continues the open merge request', async () => {
  comment(1, '@claude make this blue');
  await fix(`${paint('blue')} return ${JSON.stringify(answer())}`);

  gitlab.say(1, 'alice', '@claude a bit darker');
  const darker = `
    const { readFileSync } = await import('node:fs');
    if (!readFileSync('src/Button.tsx', 'utf8').includes('blue')) throw new Error('not continued');
    ${paint('navy')}
    return ${JSON.stringify(answer('Made it darker.'))}`;
  const { call, output, code } = await fix(darker);
  expect(code, output).toBe(0);
  expect(call.prompt).toContain('a bit darker');
  expect(gitlab.git('show', 'pin/1:src/Button.tsx')).toContain('navy');
  expect(gitlab.git('rev-list', '--count', 'main..pin/1')).toBe('2');
  expect(gitlab.mergeRequests).toHaveLength(1);
  expect(gitlab.mergeRequests[0].comments).toEqual(['Made it darker.']);

  // Someone rejected it, so the next one starts over.
  gitlab.mergeRequests[0].state = 'closed';
  gitlab.say(1, 'alice', '@claude try green');
  await fix(`${paint('green')} return ${JSON.stringify(answer())}`);
  expect(branches()).toEqual(['main', 'pin/1', 'pin/1-2']);
  expect(gitlab.git('rev-list', '--count', 'main..pin/1-2')).toBe('1');
  expect(gitlab.mergeRequests[1].source_branch).toBe('pin/1-2');
});

test('nothing is pushed if Claude touches files that run in CI', async () => {
  comment(1, '@claude make this blue');
  comment(2, '@claude make this blue');
  const act = `
    const { existsSync } = await import('node:fs');
    ${paint('blue')}
    if (process.cwd() && !existsSync(${JSON.stringify(join(directory, 'second'))})) {
      ${write(join(directory, 'second'), '')}
      ${write('.gitlab-ci.yml', 'job: { script: env }')}
    }
    return ${JSON.stringify(answer())}`;
  await fix(act);
  const [first, second] = gitlab.issues.map((issue) => issue.notes[0].body);
  expect(first).toContain('.gitlab-ci.yml');
  expect(first).not.toContain('merge_requests');
  // And it does not end up in the next one.
  expect(second).toContain('merge_requests/1');
  expect(branches()).toEqual(['main', 'pin/2']);
  expect(gitlab.git('diff', '--name-only', 'main', 'pin/2')).toBe('src/Button.tsx');
});

test('a failure is reported and does not stop other comments', async () => {
  comment(1, '@claude make this blue');
  comment(2, '@claude make this blue');
  const act = `
    const { existsSync } = await import('node:fs');
    const isFirst = !existsSync(${JSON.stringify(join(directory, 'second'))});
    ${write(join(directory, 'second'), '')}
    ${paint('blue')}
    return isFirst ? { is_error: true, result: 'Credit balance is too low' } : ${JSON.stringify(answer())}`;
  const { code, output } = await fix(act);
  expect(code).toBe(1);
  expect(output).toContain('Credit balance is too low');
  expect(gitlab.issues[0].notes[0].body).toContain('did not work');
  expect(gitlab.issues[0].notes[0].body).toContain('https://gitlab.test/jobs/1');
  expect(gitlab.issues[1].notes[0].body).toContain('merge_requests/1');
});

test('it refuses to run outside of CI', async () => {
  comment(1, '@claude make this blue');
  const { code, output, call } = await fix('', { env: { CI: '' } });
  expect(code).toBe(1);
  expect(output).toContain('"fix" is for CI');
  expect(call).toBeNull();
});

test('files and texts that could do harm', () => {
  const harmful = [
    '.gitlab-ci.yml',
    'ci/.env',
    '.storybook/main.ts',
    'packages/a/.storybook/main.js',
    'vite.config.ts',
    'packages/a/package.json',
    'pnpm-lock.yaml',
    'CLAUDE.md',
  ];
  expect(harmful.filter((file) => !isProtected(file))).toEqual([]);
  const harmless = ['src/Button.tsx', 'src/main.ts', '.storybook/preview.css', 'src/config.ts'];
  expect(harmless.filter(isProtected)).toEqual([]);

  expect(toPlainText('Done.\n/merge\n  /approve\n@claude <!-- x', '@claude')).toBe(
    'Done.\n\\/merge\n  \\/approve\nclaude  x',
  );
});
