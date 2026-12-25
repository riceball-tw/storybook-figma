import type { ComponentProps } from 'react';

const SIZES = { sm: 14, md: 16, lg: 20, xl: 32 };

export type TextProps = Omit<ComponentProps<'p'>, 'children'> & {
  children: string;
  as?: 'p' | 'span' | 'h1' | 'h2' | 'h3';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  muted?: boolean;
};

export const Text = ({ as: Element = 'p', size = 'md', muted = false, style, ...props }: TextProps) => (
  <Element
    style={{
      margin: 0,
      color: muted ? '#52525b' : '#18181b',
      fontFamily: 'system-ui, sans-serif',
      fontSize: SIZES[size],
      ...style,
    }}
    {...props}
  />
);
