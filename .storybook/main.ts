import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx'],
  // The README links to the video, because GitHub does not play it.
  staticDirs: [{ from: '../.github/assets/demo.mp4', to: '/demo.mp4' }],
  addons: [
    {
      name: 'storybook-addon-issue-comments',
      options: { repository: 'https://github.com/riceball-tw/storybook-addon-issue-comments' },
    },
  ],
};

export default config;
