/** Prints open comments for agents, or fixes them in CI. */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadMainConfig } from 'storybook/internal/common';
import { fixComments } from './fix/fix.ts';
import { type AddonOptions, resolveTracker } from './options.ts';
import { readStoryIndex } from './storybook.ts';
import { fetchTasks } from './tasks.ts';
import { findToken } from './token.ts';

const NAME = 'storybook-addon-issue-comments';

const USAGE = `Prints open comments from people in the project as JSON:

  ${NAME} [issue number]

Lets Claude fix comments that mention it, in GitLab CI:

  ${NAME} fix

  --mention <word>      The word that asks for a fix (default: @claude)
  --max-budget <usd>    Limit for each comment (default: 2)
  --model <model>       Passed to Claude Code

  -c, --config-dir <directory>    Storybook's config (default: .storybook)`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'config-dir': { type: 'string', short: 'c', default: '.storybook' },
    mention: { type: 'string', default: '@claude' },
    'max-budget': { type: 'string', default: '2' },
    model: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});

try {
  if (values.help) console.log(USAGE);
  else if (positionals[0] === 'fix') await fix();
  else await list(positionals[0]?.replace(/^#/, ''));
} catch (error) {
  console.error(`${NAME}: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}

async function list(wanted?: string) {
  const { configDir, tracker } = await readConfig();
  const { tasks, skipped } = await fetchTasks(tracker, readStoryIndex(configDir), findToken(tracker));
  if (skipped.length > 0) {
    const numbers = skipped.map((id) => `#${id}`).join(', ');
    console.error(`Skipped comments from outside the project: ${numbers}`);
  }
  const selected = wanted ? tasks.filter((task) => task.issue === wanted) : tasks;
  if (wanted && selected.length === 0) {
    throw new Error(`#${wanted} is not an open comment from someone in the project`);
  }
  console.log(JSON.stringify(selected, null, 2));
}

async function fix() {
  // It switches branches and pushes, which nobody expects in their own checkout.
  if (!process.env.CI) throw new Error('"fix" is for CI. In Claude Code, use the skill /fix-pins');
  const { configDir, tracker } = await readConfig();
  if (tracker.provider !== 'gitlab') throw new Error('"fix" only works with GitLab');
  const token = process.env.GITLAB_TOKEN;
  if (!token) throw new Error('set the CI variable GITLAB_TOKEN to a project access token');

  const succeeded = await fixComments({
    tracker,
    configDir,
    token,
    mention: values.mention,
    maxBudget: values['max-budget'],
    model: values.model,
    targetBranch: process.env.CI_DEFAULT_BRANCH ?? 'main',
  });
  if (!succeeded) process.exitCode = 1;
}

async function readConfig() {
  const configDir = resolve(values['config-dir']);
  const tracker = resolveTracker(await readOptions(configDir), configDir);
  if (!tracker) throw new Error('set the "repository" option of the addon');
  return { configDir, tracker };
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
