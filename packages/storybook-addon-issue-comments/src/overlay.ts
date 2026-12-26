import type { Placement } from './anchor.ts';
import { type CanvasPin, DRAFT_ID, type SyncPayload } from './events.ts';
import {
  type Box,
  createPin,
  createSection,
  elementAt,
  elementForBox,
  findElement,
  toBox,
} from './locate.ts';

/** Pointer travel, in px, that turns a click into a dragged section. */
const DRAG_THRESHOLD = 6;

const PIN_SIZE = 24;

/** Stories may render late, so wait before reporting a missing element. */
const DETACHED_DELAY = 1000;

const STYLES = `
  :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
  :host([data-commenting]) { pointer-events: auto; cursor: crosshair; touch-action: none; }
  div, button { position: fixed; top: 0; left: 0; box-sizing: border-box; pointer-events: none; }
  [hidden] { display: none; }
  .target { border: 1px dashed #7c3aed; }
  .section { border: 2px solid #7c3aed; border-radius: 4px; background: rgb(124 58 237 / 0.12); }
  .pin {
    min-width: ${PIN_SIZE}px; height: ${PIN_SIZE}px; margin: -${PIN_SIZE}px 0 0; padding: 0 4px;
    border: 2px solid #fff; border-radius: 12px 12px 12px 0; background: #7c3aed; color: #fff;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.4); font: 700 11px/1 system-ui, sans-serif;
    pointer-events: auto; cursor: pointer;
  }
  :host([data-commenting]) .pin { pointer-events: none; }
  /* Hang below the point when there is no room above it. */
  .pin[data-below] { margin: 0; border-radius: 0 12px 12px 12px; }
  .pin[aria-pressed='true'] { z-index: 1; background: #4c1d95; outline: 2px solid #7c3aed; }
  .pin[data-replies]::after {
    content: attr(data-replies); position: absolute; top: -8px; right: -8px; min-width: 16px;
    box-sizing: border-box; padding: 2px 4px; border: 1px solid #7c3aed; border-radius: 8px;
    background: #fff; color: #4c1d95; font-size: 10px;
  }
  .pin:focus-visible { outline: 3px solid #f59e0b; }
`;

interface Callbacks {
  onPlace: (placement: Placement) => void;
  onCancel: () => void;
  onSelect: (id: string) => void;
  /** Called with the ids of pins whose element is not in the story. */
  onDetachedChange: (ids: string[]) => void;
}

interface View {
  pin: CanvasPin;
  marker: HTMLButtonElement;
  missingSince: number | null;
}

export function createOverlay({ onPlace, onCancel, onSelect, onDetachedChange }: Callbacks) {
  const host = document.createElement('div');
  host.id = 'storybook-pins-overlay';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLES;
  const target = createLayer('target');
  const section = createLayer('section');
  shadow.append(style, target, section);
  document.body.append(host);

  let commenting = false;
  let views: View[] = [];
  let pointer: { x: number; y: number } | null = null;
  let dragStart: { x: number; y: number } | null = null;
  let frame = 0;
  let detached: string[] = [];
  /** The selected pin still has to be scrolled into view. */
  let revealPending = false;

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

  function setPins(pins: CanvasPin[]) {
    const selection = (list: CanvasPin[]) => JSON.stringify(list.find((pin) => pin.selected)?.anchor);
    if (selection(pins) !== selection(views.map((view) => view.pin))) revealPending = true;

    const previous = new Map(views.map((view) => [view.pin.id, view]));
    views = pins.map((pin) => {
      const view = previous.get(pin.id);
      previous.delete(pin.id);
      return { pin, marker: view?.marker ?? createMarker(pin.id), missingSince: view?.missingSince ?? null };
    });
    previous.forEach((view) => view.marker.remove());

    for (const { pin, marker } of views) {
      marker.ariaLabel = pin.description;
      marker.ariaPressed = String(pin.selected);
      if (pin.replies > 0) marker.dataset.replies = String(pin.replies);
      else delete marker.dataset.replies;
    }
  }

  function createMarker(id: string) {
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'pin';
    marker.hidden = true;
    marker.textContent = id === DRAFT_ID ? '' : id;
    marker.addEventListener('click', () => onSelect(id));
    shadow.append(marker);
    return marker;
  }

  /** Runs every frame while something is visible, so pins follow scrolling and animations. */
  function render(now: number) {
    const dragged = dragBox();
    let sectionBox = dragged;

    for (const view of views) {
      const { anchor, selected } = view.pin;
      const element = findElement(anchor.selector);
      const box = element && toBox(anchor, element);
      view.missingSince = element ? null : (view.missingSince ?? now);

      if (selected && box && revealPending) {
        revealPending = false;
        reveal(box, element);
      }
      if (selected && anchor.type === 'section') sectionBox ??= box;

      // While dragging, only the new section matters.
      draw(view.marker, dragged ? null : box, false);
      view.marker.toggleAttribute('data-below', box !== null && box.top < PIN_SIZE);
    }

    draw(section, sectionBox);
    draw(
      target,
      commenting && pointer && !dragStart
        ? elementAt(pointer.x, pointer.y, host).getBoundingClientRect()
        : null,
    );
    reportDetached(now);

    frame = commenting || views.length > 0 ? requestAnimationFrame(render) : 0;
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

  function reportDetached(now: number) {
    const ids = views
      .filter(({ missingSince }) => missingSince !== null && now - missingSince >= DETACHED_DELAY)
      .map(({ pin }) => pin.id);
    if (ids.join() === detached.join()) return;
    detached = ids;
    onDetachedChange(ids);
  }

  host.addEventListener('pointerdown', (event) => {
    // Clicks on pins bubble up to here as well.
    if (!commenting || event.button !== 0) return;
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
    const placement = box
      ? createSection(elementForBox(box, host), box)
      : createPin(elementAt(pointer.x, pointer.y, host), pointer.x, pointer.y);
    showDraft(placement);
    onPlace(placement);
  });

  /** Without waiting for the manager, which answers only after updating the URL. */
  function showDraft(placement: Placement) {
    setPins([
      ...views
        .filter(({ pin }) => pin.id !== DRAFT_ID)
        .map(({ pin }) => ({ ...pin, selected: false })),
      {
        id: DRAFT_ID,
        description: 'New comment',
        anchor: { ...placement, storyId: '' },
        selected: true,
        replies: 0,
      },
    ]);
  }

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
      setPins(state.pins);
      commenting = state.commenting;
      host.toggleAttribute('data-commenting', commenting);
      if (!commenting) pointer = dragStart = null;
      if (!frame) frame = requestAnimationFrame(render);
    },
  };
}
