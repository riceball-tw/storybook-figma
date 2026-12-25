import type { ComponentProps, ReactNode } from 'react';

const GAPS = { none: 0, sm: 8, md: 16, lg: 32 };
const ALIGNMENTS = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };

export type StackProps = ComponentProps<'div'> & {
  direction?: 'column' | 'row';
  gap?: 'none' | 'sm' | 'md' | 'lg';
  align?: 'start' | 'center' | 'end' | 'stretch';
  children?: ReactNode;
};

export const Stack = ({
  direction = 'column',
  gap = 'md',
  align = 'stretch',
  style,
  ...props
}: StackProps) => (
  <div
    style={{
      display: 'flex',
      flexDirection: direction,
      gap: GAPS[gap],
      alignItems: ALIGNMENTS[align],
      ...style,
    }}
    {...props}
  />
);
