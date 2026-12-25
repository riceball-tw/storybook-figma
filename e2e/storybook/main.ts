import type { StorybookConfig } from '@storybook/react-vite';
import { saveDemosTo } from '../../.storybook/builder/server';

/** A separate Storybook, so that tests do not depend on the real components. */
const config: StorybookConfig & {
  experimental_serverChannel: ReturnType<typeof saveDemosTo>;
} = {
  framework: '@storybook/react-vite',
  stories: ['./**/*.stories.tsx'],
  experimental_serverChannel: saveDemosTo('e2e/storybook/demos'),
};

export default config;
