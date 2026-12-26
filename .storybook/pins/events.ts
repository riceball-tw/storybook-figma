import type { Anchor, Placement } from './anchor';

/** Channel messages between the toolbar and panel (manager) and the canvas (preview). */
export const EVENTS = {
  /** preview -> manager: overlay loaded, send me the current state */
  READY: 'pins/ready',
  /** manager -> preview */
  SYNC: 'pins/sync',
  /** preview -> manager */
  PLACED: 'pins/placed',
  CANCELLED: 'pins/cancelled',
  SELECTED: 'pins/selected',
  STATUS: 'pins/status',
} as const;

/** Id of the pin that has no issue yet. */
export const DRAFT_ID = 'draft';

export interface CanvasPin {
  id: string;
  /** Read out by screen readers. */
  description: string;
  anchor: Anchor;
  selected: boolean;
  replies: number;
}

export interface SyncPayload {
  commenting: boolean;
  pins: CanvasPin[];
}

export type PlacedPayload = Placement;

export interface SelectedPayload {
  id: string;
}

export interface StatusPayload {
  /** Ids of pins whose element is no longer in the story. */
  detached: string[];
}
