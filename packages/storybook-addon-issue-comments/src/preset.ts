import { logger } from 'storybook/internal/node-logger';
import { type AddonOptions, resolveTracker } from './options.ts';
import { settingsScript } from './settings.ts';

/** Storybook passes the options of the addon together with its own. */
export function managerHead(head = '', options: AddonOptions & { configDir: string }) {
  const tracker = resolveTracker(options, options.configDir);
  if (!tracker) {
    logger.warn(
      'storybook-addon-issue-comments: no GitHub or GitLab repository found, so comments can only be copied. Set the "repository" option to create issues.',
    );
  }
  return `${head}\n${settingsScript({ tracker })}`;
}
