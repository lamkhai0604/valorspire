import type { Camera } from "../world/camera.ts";
import type { Point } from "../world/geometry.ts";

/** A press that moves further than this is a drag, not a tap. */
const DRAG_THRESHOLD = 8;

export interface InputHandlers {
  tap(mapPoint: Point): void;
  hover(mapPoint: Point | null): void;
  /** The player moved or zoomed the view by hand. */
  moved(): void;
}

/** Tap to act, drag to pan, wheel or pinch to zoom. */
export function attachInput(target: HTMLElement, camera: Camera, handlers: InputHandlers, signal: AbortSignal): void {
  const pointers = new Map<number, Point>();
  let pressedAt: Point | null = null;
  let dragging = false;

  const local = (e: PointerEvent | WheelEvent): Point => {
    const box = target.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  target.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    target.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) {
      pressedAt = local(e);
      dragging = false;
    } else {
      dragging = true;
    }
  }, { signal });

  target.addEventListener("pointermove", (e) => {
    const now = local(e);
    const before = pointers.get(e.pointerId);
    if (!before) {
      if (e.pointerType === "mouse") handlers.hover(camera.toMap(now));
      return;
    }
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
      const spread = (p: Point) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
      camera.zoomBy(spread(now) / spread(before), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
      // Each finger contributes half of the midpoint's movement.
      camera.panBy((now.x - before.x) / 2, (now.y - before.y) / 2);
      handlers.moved();
    } else {
      if (pressedAt && Math.hypot(now.x - pressedAt.x, now.y - pressedAt.y) > DRAG_THRESHOLD) dragging = true;
      if (dragging) {
        camera.panBy(now.x - before.x, now.y - before.y);
        handlers.moved();
      }
    }
    // Before a drag starts, keep the press point so the first pan covers the full movement.
    if (dragging || pointers.size === 2) pointers.set(e.pointerId, now);
  }, { signal });

  const release = (e: PointerEvent, cancelled: boolean) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size > 0) return;
    if (!cancelled && !dragging && pressedAt) handlers.tap(camera.toMap(pressedAt));
    pressedAt = null;
  };
  target.addEventListener("pointerup", (e) => release(e, false), { signal });
  target.addEventListener("pointercancel", (e) => release(e, true), { signal });
  target.addEventListener("pointerleave", () => handlers.hover(null), { signal });

  target.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      camera.zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0015)), local(e));
      handlers.moved();
    },
    { passive: false, signal },
  );
}
