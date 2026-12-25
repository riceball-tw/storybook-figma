import type { Meta, StoryObj } from '@storybook/react-vite';
import { Box } from '../components/Box';
import Tag from '../components/Tag';

export default {} satisfies Meta;

export const Default: StoryObj = {
  render: () => (
    <>
      <Box
        row
        footer={
          <Tag>In the footer</Tag>
        }
      >
        <Tag tone="danger" count={3}>One</Tag>
        <Tag>{"Curly {braces} & <angles>"}</Tag>
      </Box>
      <Tag>
        A longer text, which does not fit on the line of its component and so moves to one of its own
      </Tag>
    </>
  ),
};
