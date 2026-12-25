import type { ComponentProps } from 'react';

export type ButtonProps = ComponentProps<'button'> & {
  label: string;
};

export const Button = ({ label, style, ...props }: ButtonProps) => (
  // Twice the browser's default button text size (13.333px).
  <button type="button" style={{ fontSize: '26.666px', ...style }} {...props}>
    {label}
  </button>
);
