import { addons } from 'storybook/preview-api';
import {
  EVENTS,
  type PlacedPayload,
  type SelectedPayload,
  type StatusPayload,
  type SyncPayload,
} from './events.ts';
import { createOverlay } from './overlay.ts';

addons.ready().then((channel) => {
  const overlay = createOverlay({
    onPlace: (placement) => channel.emit(EVENTS.PLACED, placement satisfies PlacedPayload),
    onCancel: () => channel.emit(EVENTS.CANCELLED),
    onSelect: (id) => channel.emit(EVENTS.SELECTED, { id } satisfies SelectedPayload),
    onDetachedChange: (detached) =>
      channel.emit(EVENTS.STATUS, { detached } satisfies StatusPayload),
  });
  channel.on(EVENTS.SYNC, (state: SyncPayload) => overlay.update(state));
  channel.emit(EVENTS.READY);
});
