export interface TagProps {
  children: string;
  tone?: 'info' | 'danger';
  count?: number;
  /** Fails on purpose. */
  broken?: boolean;
  onRemove?: () => void;
}

export default function Tag({ children, tone = 'info', count, broken = false }: TagProps) {
  if (broken) throw new Error('Tag is broken');
  return (
    <div style={{ width: 100, height: 40, color: tone === 'danger' ? 'red' : 'blue' }}>
      {children} {count}
    </div>
  );
}
