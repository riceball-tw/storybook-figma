import type { StorybookConfig } from '@storybook/react-vite';

/** A separate Storybook, so that tests do not depend on the real components. */
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['./*.stories.tsx'],
  addons: [
    {
      name: 'storybook-addon-issue-comments',
      options: {
        provider: 'github',
        repository: process.env.E2E_REPOSITORY ?? 'https://git.test/org/from-options',
      },
    },
  ],
};

export default config;
