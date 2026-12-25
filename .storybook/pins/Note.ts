import { styled } from 'storybook/theming/emotion';

export const Note = styled.p(({ theme }) => ({
  margin: 0,
  color: theme.textMutedColor,
  fontSize: theme.typography.size.s1,
}));
