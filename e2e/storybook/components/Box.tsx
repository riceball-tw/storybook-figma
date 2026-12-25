import type { ReactNode } from 'react';

export interface BoxProps {
  row?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
}

export const Box = ({ row = false, children, footer }: BoxProps) => (
  <div style={{ padding: 20, border: '1px solid' }}>
    <div style={{ display: 'flex', flexDirection: row ? 'row' : 'column', gap: 20 }}>{children}</div>
    {footer && <footer style={{ marginTop: 20 }}>{footer}</footer>}
  </div>
);
