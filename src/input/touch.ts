export interface GestureHandlers {
  moveHorizontal(dir: -1 | 1): void;
  softDropStep(): boolean;
  rotateCW(): void;
  hardDrop(): void;
  hold(): void;
  getThreshold(): number;
}

const TAP_SLOP = 14;
const LONG_PRESS_MS = 400;

/**
 * Reine Touch-Steuerung direkt auf dem Spielfeld:
 * - kurz tippen: im Uhrzeigersinn drehen
 * - lange tippen (gedrückt halten, ohne zu ziehen): Hard Drop
 * - horizontal ziehen: verschieben (schrittweise pro Zelle)
 * - nach unten ziehen: Soft Drop (schrittweise)
 * - schneller Flick nach unten: Hard Drop
 * - nach oben wischen: Hold
 */
export function attachBoardGestures(el: HTMLElement, handlers: GestureHandlers): void {
  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let lastX = 0;
  let lastY = 0;
  let accX = 0;
  let accY = 0;
  let moved = false;
  let longPressFired = false;
  let longPressTimer: number | undefined;

  const clearLongPress = () => {
    if (longPressTimer !== undefined) {
      window.clearTimeout(longPressTimer);
      longPressTimer = undefined;
    }
  };

  const reset = () => {
    pointerId = null;
    accX = 0;
    accY = 0;
    moved = false;
    longPressFired = false;
  };

  el.addEventListener('pointerdown', (e: PointerEvent) => {
    if (pointerId !== null || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerId = e.pointerId;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    startTime = performance.now();
    accX = 0;
    accY = 0;
    moved = false;
    longPressFired = false;
    clearLongPress();
    const id = e.pointerId;
    // Lange tippen (ohne Bewegung) → Hard Drop
    longPressTimer = window.setTimeout(() => {
      longPressTimer = undefined;
      if (pointerId === id && !moved) {
        longPressFired = true;
        handlers.hardDrop();
      }
    }, LONG_PRESS_MS);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* Pointer-Capture ist optional */
    }
  });

  el.addEventListener('pointermove', (e: PointerEvent) => {
    if (e.pointerId !== pointerId || longPressFired) return;
    const threshold = Math.max(16, handlers.getThreshold());
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
      if (!moved) {
        moved = true;
        clearLongPress();
      }
    }

    // Horizontal: pro überschrittener Schwelle eine Zelle
    accX += dx;
    while (Math.abs(accX) >= threshold) {
      handlers.moveHorizontal(accX > 0 ? 1 : -1);
      accX -= Math.sign(accX) * threshold;
    }

    // Vertikal nach unten: Soft-Drop-Schritte
    accY += dy;
    const softThreshold = threshold * 0.85;
    while (accY >= softThreshold) {
      if (!handlers.softDropStep()) break;
      accY -= softThreshold;
    }
    if (accY < 0) accY = 0;
  });

  const finish = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    clearLongPress();
    const x = e.clientX;
    const y = e.clientY;
    const duration = Math.max(1, performance.now() - startTime);
    const totalX = x - startX;
    const totalY = y - startY;
    const velocityY = totalY / duration;
    const wasMoved = moved;
    const fired = longPressFired;
    reset();

    // Hard Drop durch langes Tippen wurde bereits ausgelöst
    if (fired) return;

    // Kurzer Tipp ohne Bewegung → drehen
    if (!wasMoved && Math.abs(totalX) < TAP_SLOP && Math.abs(totalY) < TAP_SLOP && duration < LONG_PRESS_MS) {
      handlers.rotateCW();
      return;
    }

    // Kräftiger Flick nach unten → Hard Drop
    if (totalY > 70 && velocityY > 0.55 && Math.abs(totalY) > Math.abs(totalX) * 1.2) {
      handlers.hardDrop();
      return;
    }
    // Wischen nach oben → Hold
    if (totalY < -55 && Math.abs(totalY) > Math.abs(totalX) * 1.2) {
      handlers.hold();
    }
  };

  const cancel = (e: PointerEvent) => {
    if (e.pointerId === pointerId) {
      clearLongPress();
      reset();
    }
  };

  el.addEventListener('pointerup', finish);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
