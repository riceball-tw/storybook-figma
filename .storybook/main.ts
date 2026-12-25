import type { StorybookConfig } from '@storybook/react-vite';
import { saveDemosTo } from './builder/server';

/** The dev server applies this hook, but Storybook's types leave it out. */
type ServerChannel = { experimental_serverChannel: ReturnType<typeof saveDemosTo> };

const config: StorybookConfig & ServerChannel = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx', './DemoBuilder.stories.tsx'],
  experimental_serverChannel: saveDemosTo('src/demos'),
};

export default config;
