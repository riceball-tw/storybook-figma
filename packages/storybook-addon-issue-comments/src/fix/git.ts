import { execFileSync } from 'node:child_process';
import type { GitLab } from './gitlab.ts';

const AUTHOR = { name: 'Claude', email: 'noreply@anthropic.com' };

/** Git in the checkout of the job. */
export function createGit(directory: string, remote: GitLab['remote']) {
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: directory,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME ?? AUTHOR.name,
        GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL ?? AUTHOR.email,
        GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME ?? AUTHOR.name,
        GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL ?? AUTHOR.email,
        // Not as an argument, where other processes could see the token.
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `http.${remote.url}.extraHeader`,
        GIT_CONFIG_VALUE_0: `Authorization: Basic ${btoa(`oauth2:${remote.token}`)}`,
        GIT_TERMINAL_PROMPT: '0',
      },
    });
  const start = git('rev-parse', 'HEAD').trim();

  return {
    /** Existing branches with this name, or with this name and a number. Newest first. */
    findBranches(name: string): string[] {
      const refs = [`refs/heads/${name}`, `refs/heads/${name}-*`];
      const numberOf = (branch: string) => Number(branch.slice(name.length + 1) || 1);
      return git('ls-remote', remote.url, ...refs)
        .split('\n')
        .flatMap((line) => line.split('refs/heads/')[1] ?? [])
        .filter((branch) => Number.isInteger(numberOf(branch)))
        .sort((a, b) => numberOf(b) - numberOf(a));
    },
    checkoutRemote(branch: string) {
      git('fetch', '--quiet', remote.url, `refs/heads/${branch}`);
      git('checkout', '--quiet', '--detach', 'FETCH_HEAD');
    },
    /** Changed and new files, apart from ignored ones. */
    listChanges(): string[] {
      return git('status', '--porcelain', '-z', '--untracked-files=all', '--no-renames')
        .split('\0')
        .filter(Boolean)
        .map((entry) => entry.slice(3));
    },
    commitAndPush(files: string[], message: string, branch: string) {
      git('add', '--all', '--', ...files);
      git('commit', '--quiet', '--no-verify', '--message', message, '--', ...files);
      git('push', '--quiet', remote.url, `HEAD:refs/heads/${branch}`);
    },
    /** Back to where the job started, without `files` that were not committed. */
    reset(files: string[]) {
      git('checkout', '--quiet', '--force', '--detach', start);
      if (files.length > 0) git('clean', '--quiet', '--force', '-d', '--', ...files);
    },
  };
}
