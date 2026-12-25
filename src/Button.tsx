import type { ComponentProps } from 'react';

export type ButtonProps = ComponentProps<'button'> & {
  label: string;
};

export const Button = ({ label, ...props }: ButtonProps) => (
  <button type="button" {...props}>
    {label}
  </button>
);
