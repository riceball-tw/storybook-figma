import type { Meta, StoryObj } from '@storybook/react-vite';
import { DemoBuilder } from '../../.storybook/builder/DemoBuilder';

export default { title: 'Builder', parameters: { layout: 'fullscreen' } } satisfies Meta;

const stories = {
  files: import.meta.glob(['./components/*.stories.tsx', './demos/*.stories.tsx']),
  from: 'e2e/storybook',
};

export const Default: StoryObj = {
  render: () => (
    <DemoBuilder
      stories={stories}
      directory="e2e/storybook/demos"
      tracker={{ provider: 'github', repository: 'https://github.test/org/repo' }}
    />
  ),
};
