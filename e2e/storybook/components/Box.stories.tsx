import type { Meta, StoryObj } from '@storybook/react-vite';
import { Box } from './Box';

const meta = { component: Box } satisfies Meta<typeof Box>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
