/** Prints open comments as JSON, for agents. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadMainConfig } from 'storybook/internal/common';
import type { IssueTracker } from './issue.ts';
import { type AddonOptions, resolveTracker } from './options.ts';
import { type StoryIndex, fetchTasks } from './tasks.ts';

const NAME = 'storybook-addon-issue-comments';

const USAGE = `Prints open comments from people in the project as JSON.

  ${NAME} [issue number] [-c <Storybook config directory>]`;

try {
  await main();
} catch (error) {
  console.error(`Could not list comments: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'config-dir': { type: 'string', short: 'c', default: '.storybook' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(USAGE);

  const configDir = resolve(values['config-dir']);
  const wanted = positionals[0]?.replace(/^#/, '');
  const tracker = resolveTracker(await readOptions(configDir), configDir);
  if (!tracker) throw new Error(`set the "repository" option of ${NAME}`);

  const { tasks, skipped } = await fetchTasks(tracker, readStoryIndex(configDir), findToken(tracker));
  if (skipped.length > 0) {
    const list = skipped.map((id) => `#${id}`).join(', ');
    console.error(`Skipped comments from outside the project: ${list}`);
  }
  const selected = wanted ? tasks.filter((task) => task.issue === wanted) : tasks;
  if (wanted && selected.length === 0) {
    throw new Error(`#${wanted} is not an open comment from someone in the project`);
  }
  console.log(JSON.stringify(selected, null, 2));
}

/** The same options as in Storybook. */
async function readOptions(configDir: string): Promise<AddonOptions> {
  const { addons = [] } = await loadMainConfig({ configDir });
  for (const addon of addons) {
    // Monorepos often use the absolute path of an addon.
    const name = typeof addon === 'string' ? addon : addon.name;
    if (name.includes(NAME)) return (typeof addon === 'string' ? undefined : addon.options) ?? {};
  }
  throw new Error(`${NAME} is not in the addons of ${configDir}`);
}

function readStoryIndex(configDir: string): StoryIndex {
  const manifest = createRequire(join(configDir, 'main.js')).resolve('storybook/package.json');
  const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
  const storybook = join(dirname(manifest), typeof bin === 'string' ? bin : bin.storybook);

  const directory = mkdtempSync(join(tmpdir(), 'issue-comments-'));
  try {
    const file = join(directory, 'index.json');
    const args = [storybook, 'index', '--quiet', '--config-dir', configDir, '--output-file', file];
    execFileSync(process.execPath, args, { stdio: 'ignore' });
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
