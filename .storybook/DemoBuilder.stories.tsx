import type { Meta, StoryObj } from '@storybook/react-vite';
import { DemoBuilder } from './builder/DemoBuilder';
import config from './pins.config';

const meta = {
  title: 'Demo builder',
  parameters: { layout: 'fullscreen' },
  tags: ['!test', '!manifest'],
} satisfies Meta;

export default meta;

const stories = { files: import.meta.glob('../src/**/*.stories.tsx'), from: '.storybook' };

export const Builder: StoryObj = {
  name: 'Demo builder',
  render: () => <DemoBuilder stories={stories} directory="src/demos" tracker={config.issues} />,
};
