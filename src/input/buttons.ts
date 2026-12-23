/** Hält ein Button gedrückt (für Links/Rechts/Soft Drop): pointerdown/up/cancel. */
export function attachHoldButton(
  el: HTMLElement,
  onDown: () => void,
  onUp: () => void,
): void {
  let active = false;
  const down = (e: PointerEvent) => {
    e.preventDefault();
    if (active) return;
    active = true;
    el.classList.add('is-active');
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* Pointer-Capture ist optional */
    }
    onDown();
  };
  const up = () => {
    if (!active) return;
    active = false;
    el.classList.remove('is-active');
    onUp();
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** Einmaliger Tastendruck (Drehen, Hard Drop, Hold). */
export function attachTapButton(el: HTMLElement, onTap: () => void): void {
  const down = (e: PointerEvent) => {
    e.preventDefault();
    el.classList.add('is-active');
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* optional */
    }
    onTap();
  };
  const up = () => el.classList.remove('is-active');
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
