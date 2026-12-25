import type { StorybookConfig } from '@storybook/react-vite';

/** A separate Storybook, so that tests do not depend on the real components. */
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['./*.stories.tsx'],
};

export default config;
