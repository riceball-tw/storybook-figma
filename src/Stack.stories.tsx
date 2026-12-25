import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Stack } from './Stack';

const meta = {
  component: Stack,
} satisfies Meta<typeof Stack>;

export default meta;

const children = ['One', 'Two', 'Three'].map((label) => <Button key={label} label={label} />);

export const Default: StoryObj<typeof meta> = {
  args: { children },
};

export const Row: StoryObj<typeof meta> = {
  args: { direction: 'row', align: 'center', children },
};
