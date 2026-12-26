import { mkdtempSync, rmSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { logger } from 'storybook/internal/node-logger';
import { serveComments } from './devServer.ts';
import type { IssueTracker } from './issue.ts';
import { type AddonOptions, resolveTracker } from './options.ts';
import { settingsScript } from './settings.ts';
import { saveComments } from './snapshot.ts';
import { findToken } from './token.ts';

const NAME = 'storybook-addon-issue-comments';

/** Storybook passes the options of the addon together with its own. */
type Options = AddonOptions & { configDir: string; configType?: 'DEVELOPMENT' | 'PRODUCTION' };

type StaticDirectory = string | { from: string; to: string };

let token: { value: string | undefined } | undefined;
/** Storybook asks for the static directories more than once. */
let savedComments: Promise<string> | undefined;

export function managerHead(head = '', options: Options) {
  const tracker = resolveTracker(options, options.configDir);
  if (!tracker) {
    logger.warn(
      `${NAME}: no GitHub or GitLab repository found, so comments can only be copied. Set the "repository" option to create issues.`,
    );
  }
  const hasFiles =
    tracker !== undefined &&
    (options.configType === 'PRODUCTION'
      ? options.publishComments === true
      : getToken(tracker) !== undefined);
  return `${head}\n${settingsScript({ tracker, hasFiles })}`;
}

/** Only runs in development. */
export function experimental_devServer<App extends { use: (handler: RequestListener) => unknown }>(
  app: App,
  options: Options,
) {
  const tracker = resolveTracker(options, options.configDir);
  const value = tracker && getToken(tracker);
  if (tracker && value) {
    const handler = serveComments(tracker, value, (error) =>
      logger.warn(`${NAME}: could not load comments with your login: ${messageOf(error)}`),
    );
    app.use(handler as unknown as RequestListener);
  }
  return app;
}

export async function staticDirs(directories: StaticDirectory[] = [], options: Options) {
  if (options.configType !== 'PRODUCTION' || !options.publishComments) return directories;
  savedComments ??= saveForBuild(options);
  return [...directories, { from: await savedComments, to: '/' }];
}

async function saveForBuild(options: Options) {
  const tracker = resolveTracker(options, options.configDir);
  if (!tracker) throw new Error(`${NAME}: "publishComments" needs the "repository" option`);

  const directory = mkdtempSync(join(tmpdir(), 'issue-comments-'));
  process.on('exit', () => rmSync(directory, { recursive: true, force: true }));
  try {
    const count = await saveComments(directory, tracker, getToken(tracker));
    logger.info(`${NAME}: publishing ${count} open comments with this Storybook`);
  } catch (error) {
    const variable = tracker.provider === 'gitlab' ? 'GITLAB_TOKEN' : 'GITHUB_TOKEN';
    throw new Error(
      `${NAME}: could not load the comments to publish: ${messageOf(error)}. Private repositories need ${variable}.`,
    );
  }
  return directory;
}

function getToken(tracker: IssueTracker) {
  token ??= { value: findToken(tracker) };
  return token.value;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
