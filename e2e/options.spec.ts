import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import {
  resolveTracker,
  toWebAddress,
} from '../packages/storybook-addon-issue-comments/src/options.ts';
import { settingsScript } from '../packages/storybook-addon-issue-comments/src/settings.ts';
import { CARD } from './canvas';

const WEB = 'https://github.com/org/repo';

for (const [remote, address] of [
  ['https://github.com/org/repo.git', WEB],
  ['https://github.com/org/repo/', WEB],
  ['git@github.com:org/repo.git', WEB],
  ['git@github.com-work:org/repo.git', WEB],
  ['ssh://git@github.com:22/org/repo.git', WEB],
  ['git@gitlab.example.com:group/sub/repo.git', 'https://gitlab.example.com/group/sub/repo'],
  ['http://gitlab.local:8080/group/repo', 'http://gitlab.local:8080/group/repo'],
  // Secrets, which must never reach the published Storybook.
  ['https://gitlab-ci-token:SECRET@gitlab.com/g/repo.git', 'https://gitlab.com/g/repo'],
  ['https://SECRET@github.com/org/repo.git', WEB],
  ['https://github.com/org/repo.git?private_token=SECRET#SECRET', WEB],
  ['SECRET:SECRET@github.com:org/repo.git', WEB],
  ['../repo', null],
  ['/home/me/repo', null],
  ['file:///home/me/repo', null],
  ['C:\\Users\\me\\repo', null],
  ['C:/Users/me/repo', null],
] as const) {
  test(`git remote: ${remote}`, () => {
    expect(toWebAddress(remote)).toBe(address);
  });
}

test('the repository comes from the options, or else from git', ({}, testInfo) => {
  const directory = testInfo.outputPath('project');
  execFileSync('git', ['init', '-q', directory]);
  expect(resolveTracker({}, directory)).toBeUndefined();

  const setRemote = (url: string) =>
    execFileSync('git', ['-C', directory, 'config', 'remote.origin.url', url]);
  setRemote('https://gitlab-ci-token:SECRET@gitlab.example.com/group/repo.git');
  expect(resolveTracker({}, directory)).toEqual({
    provider: 'gitlab',
    repository: 'https://gitlab.example.com/group/repo',
  });
  expect(resolveTracker({ repository: WEB }, directory)).toEqual({
    provider: 'github',
    repository: WEB,
  });

  // Not everything git knows can hold issues, but options are meant to work.
  setRemote('https://code.example.com/org/repo');
  expect(resolveTracker({}, directory)).toBeUndefined();
  expect(resolveTracker({ provider: 'gitlab' }, directory)?.provider).toBe('gitlab');
  expect(() => resolveTracker({ repository: 'https://code.example.com/a/b' }, directory)).toThrow(
    'set the "provider" option',
  );
  expect(() => resolveTracker({ repository: 'org/repo' }, directory)).toThrow('web address');
});

test('settings cannot break out of their script', () => {
  const script = settingsScript({
    tracker: { provider: 'github', repository: 'https://x.test/</script><script>alert(1)//' },
  });
  expect(script.match(/<\/?script>/g)).toEqual(['<script>', '</script>']);
});

test('the options reach the Comments panel', async ({ page }) => {
  await page.route(/\/api\/v3\//, (route) => route.fulfill({ json: [] }));
  const request = page.waitForRequest(/git\.test\/api\/v3\/repos\/org\/from-options\/issues/);
  await page.goto(`?path=/story/${CARD}`);
  await request;
});
