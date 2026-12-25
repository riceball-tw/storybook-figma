import type { Meta, StoryObj } from '@storybook/react-vite';
import { Text } from './Text';

const meta = {
  component: Text,
} satisfies Meta<typeof Text>;

export default meta;

export const Default: StoryObj<typeof meta> = {
  args: { children: 'The quick brown fox jumps over the lazy dog.' },
};

export const Heading: StoryObj<typeof meta> = {
  args: { as: 'h1', size: 'xl', children: 'Heading' },
};
