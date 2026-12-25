import { type ComponentProps, useId } from 'react';

export type InputProps = Omit<ComponentProps<'input'>, 'type'> & {
  label: string;
  type?: 'text' | 'email' | 'password' | 'number';
  placeholder?: string;
  disabled?: boolean;
};

export const Input = ({ label, id, type = 'text', style, ...props }: InputProps) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div style={{ display: 'grid', gap: 4, fontFamily: 'system-ui, sans-serif', fontSize: 16 }}>
      <label htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        type={type}
        style={{
          padding: '8px 12px',
          border: '1px solid #71717a',
          borderRadius: 4,
          font: 'inherit',
          ...style,
        }}
        {...props}
      />
    </div>
  );
};
