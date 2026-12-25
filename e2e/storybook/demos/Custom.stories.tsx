import type { Meta, StoryObj } from '@storybook/react-vite';
import Tag from '../components/Tag';

export default {} satisfies Meta;

export const Default: StoryObj = {
  render: () => <Tag onRemove={() => {}}>With a handler</Tag>,
};
