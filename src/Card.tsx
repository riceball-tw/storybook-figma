import type { ComponentProps, ReactNode } from 'react';

export type CardProps = Omit<ComponentProps<'section'>, 'title'> & {
  title?: string;
  children?: ReactNode;
};

export const Card = ({ title, children, style, ...props }: CardProps) => (
  <section
    style={{
      padding: 24,
      border: '1px solid #d4d4d8',
      borderRadius: 8,
      background: '#fff',
      fontFamily: 'system-ui, sans-serif',
      ...style,
    }}
    {...props}
  >
    {title && <h2 style={{ margin: '0 0 16px', fontSize: 20 }}>{title}</h2>}
    {children}
  </section>
);
