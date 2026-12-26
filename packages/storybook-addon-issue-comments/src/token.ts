import { execFileSync } from 'node:child_process';
import type { IssueTracker } from './issue.ts';

/** From the environment, or else from someone who is signed in to the CLI of the provider. */
export function findToken({ provider, repository }: IssueTracker): string | undefined {
  const { host } = new URL(repository);
  const [variable, command, args] =
    provider === 'gitlab'
      ? (['GITLAB_TOKEN', 'glab', ['config', 'get', 'token', '--host', host]] as const)
      : (['GITHUB_TOKEN', 'gh', ['auth', 'token', '--hostname', host]] as const);
  if (process.env[variable]) return process.env[variable];
  try {
    const stdio = ['ignore', 'pipe', 'ignore'] as const;
    return execFileSync(command, args, { encoding: 'utf8', stdio: [...stdio] }).trim() || undefined;
  } catch {
    return undefined; // Not installed or not signed in.
  }
}
