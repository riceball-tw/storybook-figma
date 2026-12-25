/**
 * Prints open comment pins as JSON, for agents.
 *
 *   pnpm --silent pins        all pins
 *   pnpm --silent pins 12     the pin of issue 12
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import config from '../.storybook/pins.config.ts';
import type { IssueTracker, PinsConfig } from '../.storybook/pins/issue.ts';
import { type StoryIndex, fetchTasks } from '../.storybook/pins/tasks.ts';

const { issues: tracker }: PinsConfig = config;
const wanted = process.argv[2]?.replace(/^#/, '');

try {
  if (!tracker) throw new Error('set your repository in .storybook/pins.config.ts');
  const { tasks, skipped } = await fetchTasks(tracker, readStoryIndex(), findToken(tracker));

  if (skipped.length > 0) {
    console.error(`Skipped comments from outside the project: ${skipped.map((id) => `#${id}`).join(', ')}`);
  }
  const selected = wanted ? tasks.filter((task) => task.issue === wanted) : tasks;
  if (wanted && selected.length === 0) {
    throw new Error(`#${wanted} is not an open pin from someone in the project`);
  }
  console.log(JSON.stringify(selected, null, 2));
} catch (error) {
  console.error(`Could not list pins: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}

function readStoryIndex(): StoryIndex {
  const directory = mkdtempSync(join(tmpdir(), 'pins-'));
  try {
    const file = join(directory, 'index.json');
    execFileSync('storybook', ['index', '--quiet', '--output-file', file], { stdio: 'ignore' });
    return JSON.parse(readFileSync(file, 'utf8'));
  } finally {
    rmSync(directory, { recursive: true });
  }
}

/** Optional for public repositories, apart from the lower rate limit. */
function findToken({ provider, repository }: IssueTracker): string | undefined {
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
