import type { Meta, StoryObj } from '@storybook/react-vite';
import Tag from './Tag';

const meta = { component: Tag } satisfies Meta<typeof Tag>;
export default meta;

export const Default: StoryObj<typeof meta> = { args: { children: 'Tag' } };
