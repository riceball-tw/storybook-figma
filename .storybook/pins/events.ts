import type { Anchor, Placement } from './anchor';

/** Channel messages between the toolbar (manager) and the canvas (preview). */
export const EVENTS = {
  /** preview -> manager: overlay loaded, send me the current state */
  READY: 'pins/ready',
  /** manager -> preview */
  SYNC: 'pins/sync',
  /** preview -> manager */
  PLACED: 'pins/placed',
  CANCELLED: 'pins/cancelled',
  STATUS: 'pins/status',
} as const;

export interface SyncPayload {
  commenting: boolean;
  anchor: Anchor | null;
}

export type PlacedPayload = Placement;

export interface StatusPayload {
  /** The element the comment was attached to is no longer in the story. */
  detached: boolean;
}
