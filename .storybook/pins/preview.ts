import { addons } from 'storybook/preview-api';
import { EVENTS, type PlacedPayload, type StatusPayload, type SyncPayload } from './events';
import { createOverlay } from './overlay';

addons.ready().then((channel) => {
  const overlay = createOverlay({
    onPlace: (placement) => channel.emit(EVENTS.PLACED, placement satisfies PlacedPayload),
    onCancel: () => channel.emit(EVENTS.CANCELLED),
    onDetachedChange: (detached) =>
      channel.emit(EVENTS.STATUS, { detached } satisfies StatusPayload),
  });
  channel.on(EVENTS.SYNC, (state: SyncPayload) => overlay.update(state));
  channel.emit(EVENTS.READY);
});
