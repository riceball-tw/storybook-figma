import { useEffect, useState } from 'react';

const FEEDBACK_DURATION = 2000;

/** Storybook has a hook for this as well, but only in recent versions. */
export function useCopy(text: string) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), FEEDBACK_DURATION);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return {
    copied,
    copy: () => void navigator.clipboard.writeText(text).then(() => setCopied(true)),
  };
}
