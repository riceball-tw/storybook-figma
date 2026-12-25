import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Fixture' } satisfies Meta;
export default meta;

export const Card: StoryObj = {
  render: () => (
    <article style={{ width: '50%', margin: '60px 0 0 60px', padding: 40, border: '1px solid' }}>
      <h2>Title</h2>
      <button type="button" data-comment-id="save">
        Save
      </button>
    </article>
  ),
};

export const Tall: StoryObj = {
  render: () => (
    <div style={{ paddingTop: 3000, paddingBottom: 3000 }}>
      <button type="button" data-comment-id="save">
        Save
      </button>
    </div>
  ),
};
