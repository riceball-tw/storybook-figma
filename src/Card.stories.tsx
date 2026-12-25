import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from './Card';
import { Text } from './Text';

const meta = {
  component: Card,
} satisfies Meta<typeof Card>;

export default meta;

export const Default: StoryObj<typeof meta> = {
  args: { title: 'Card title', children: <Text>Anything can go in here.</Text> },
};
