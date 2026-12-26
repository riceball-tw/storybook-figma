import type { MouseEvent } from 'react';

const WIDTH = 760;
const HEIGHT = 820;

/**
 * Opens a link in a small window over Storybook. Returns null if it opens in a tab instead, because
 * popups are blocked or someone asked for a tab.
 */
export function openInPopup(event: MouseEvent<HTMLAnchorElement>): Window | null {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;

  const width = Math.min(WIDTH, window.screen.availWidth);
  const height = Math.min(HEIGHT, window.screen.availHeight);
  const left = Math.round(window.screenX + (window.outerWidth - width) / 2);
  const top = Math.round(window.screenY + (window.outerHeight - height) / 2);
  const popup = window.open(
    event.currentTarget.href,
    '_blank',
    `popup,width=${width},height=${height},left=${left},top=${top}`,
  );
  if (!popup) return null;

  event.preventDefault();
  // The other site must not be able to navigate Storybook.
  popup.opener = null;
  return popup;
}
