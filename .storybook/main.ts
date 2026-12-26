import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx'],
  addons: [
    {
      name: 'storybook-addon-issue-comments',
      options: { repository: 'https://github.com/riceball-tw/storybook-addon-issue-comments' },
    },
  ],
};

export default config;
