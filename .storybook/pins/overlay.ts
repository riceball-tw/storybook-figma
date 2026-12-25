import type { Anchor, Placement } from './anchor';
import type { SyncPayload } from './events';
import {
  type Box,
  createPin,
  createSection,
  elementAt,
  elementForBox,
  findElement,
  toBox,
} from './locate';

/** Pointer travel, in px, that turns a click into a dragged section. */
const DRAG_THRESHOLD = 6;

const PIN_SIZE = 24;

/** Stories may render late, so wait before reporting a missing element. */
const DETACHED_DELAY = 1000;

const STYLES = `
  :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
  :host([data-commenting]) { pointer-events: auto; cursor: crosshair; touch-action: none; }
  div { position: fixed; top: 0; left: 0; box-sizing: border-box; pointer-events: none; }
  [hidden] { display: none; }
  .target { border: 1px dashed #7c3aed; }
  .section { border: 2px solid #7c3aed; border-radius: 4px; background: rgb(124 58 237 / 0.12); }
  .pin {
    width: ${PIN_SIZE}px; height: ${PIN_SIZE}px; margin: -${PIN_SIZE}px 0 0; border: 2px solid #fff;
    border-radius: 50% 50% 50% 0; background: #7c3aed; box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
  }
  /* Hang below the point when there is no room above it. */
  .pin[data-below] { margin: 0; border-radius: 0 50% 50% 50%; }
`;

interface Callbacks {
  onPlace: (placement: Placement) => void;
  onCancel: () => void;
  onDetachedChange: (detached: boolean) => void;
}

export function createOverlay({ onPlace, onCancel, onDetachedChange }: Callbacks) {
  const host = document.createElement('div');
  host.id = 'storybook-pins-overlay';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLES;
  const target = createLayer('target');
  const section = createLayer('section');
  const pin = createLayer('pin');
  shadow.append(style, target, section, pin);
  document.body.append(host);

  let commenting = false;
  /** Without a story id while the manager has yet to confirm a new placement. */
  let anchor: Placement | Anchor | null = null;
  let pointer: { x: number; y: number } | null = null;
  let dragStart: { x: number; y: number } | null = null;
  let frame = 0;
  let missingSince: number | null = null;
  let detached = false;
  let revealed = false;

  function createLayer(className: string) {
    const layer = document.createElement('div');
    layer.className = className;
    layer.hidden = true;
    return layer;
  }

  function draw(layer: HTMLElement, box: Box | null, resize = true) {
    layer.hidden = !box;
    if (!box) return;
    layer.style.transform = `translate(${box.left}px, ${box.top}px)`;
    if (resize) {
      layer.style.width = `${box.width}px`;
      layer.style.height = `${box.height}px`;
    }
  }

  function dragBox(): Box | null {
    if (!dragStart || !pointer) return null;
    const width = Math.abs(pointer.x - dragStart.x);
    const height = Math.abs(pointer.y - dragStart.y);
    if (Math.max(width, height) < DRAG_THRESHOLD) return null;
    return {
      left: Math.min(pointer.x, dragStart.x),
      top: Math.min(pointer.y, dragStart.y),
      width: Math.max(width, 1),
      height: Math.max(height, 1),
    };
  }

  /** Runs every frame while something is visible, so pins follow scrolling and animations. */
  function render(now: number) {
    const dragged = dragBox();
    const element = anchor && findElement(anchor.selector);
    const placed = anchor && element ? toBox(anchor, element) : null;

    if (placed && element && !revealed) {
      revealed = true;
      reveal(placed, element);
    }
    trackDetached(anchor !== null && !element, now);

    draw(section, dragged ?? (anchor?.type === 'section' ? placed : null));
    draw(pin, !dragged && anchor?.type === 'pin' ? placed : null, false);
    pin.toggleAttribute('data-below', placed !== null && placed.top < PIN_SIZE);
    draw(
      target,
      commenting && pointer && !dragStart
        ? elementAt(pointer.x, pointer.y, host).getBoundingClientRect()
        : null,
    );

    frame = commenting || anchor ? requestAnimationFrame(render) : 0;
  }

  function reveal(box: Box, element: Element) {
    const visible =
      box.left >= 0 && box.left <= window.innerWidth && box.top >= 0 && box.top <= window.innerHeight;
    if (visible) return;
    if (element === document.body) {
      window.scrollBy(box.left - window.innerWidth / 2, box.top - window.innerHeight / 2);
    } else {
      element.scrollIntoView({ block: 'center', inline: 'center' });
    }
  }

  function trackDetached(missing: boolean, now: number) {
    missingSince = missing ? (missingSince ?? now) : null;
    const next = missingSince !== null && now - missingSince >= DETACHED_DELAY;
    if (next === detached) return;
    detached = next;
    onDetachedChange(detached);
  }

  host.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    host.setPointerCapture(event.pointerId);
    pointer = dragStart = { x: event.clientX, y: event.clientY };
  });

  host.addEventListener('pointermove', (event) => {
    pointer = { x: event.clientX, y: event.clientY };
  });

  host.addEventListener('pointerleave', () => {
    if (!dragStart) pointer = null;
  });

  host.addEventListener('pointercancel', () => {
    pointer = dragStart = null;
  });

  host.addEventListener('pointerup', (event) => {
    if (!dragStart) return;
    pointer = { x: event.clientX, y: event.clientY };
    const box = dragBox();
    dragStart = null;
    // Show it right away: the manager answers only after updating the URL.
    anchor = box
      ? createSection(elementForBox(box, host), box)
      : createPin(elementAt(pointer.x, pointer.y, host), pointer.x, pointer.y);
    onPlace(anchor);
  });

  window.addEventListener(
    'keydown',
    (event) => {
      if (!commenting || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    },
    { capture: true },
  );

  return {
    update(state: SyncPayload) {
      if (JSON.stringify(state.anchor) !== JSON.stringify(anchor)) {
        anchor = state.anchor;
        missingSince = null;
        revealed = false;
      }
      commenting = state.commenting;
      host.toggleAttribute('data-commenting', commenting);
      if (!commenting) pointer = dragStart = null;
      if (!frame) frame = requestAnimationFrame(render);
    },
  };
}
