export interface GestureHandlers {
  moveHorizontal(dir: -1 | 1): void;
  softDropStep(): boolean;
  rotateCW(): void;
  hardDrop(): void;
  hold(): void;
  getThreshold(): number;
}

/**
 * Gesten direkt auf dem Spielfeld:
 * - Tippen: im Uhrzeigersinn drehen
 * - horiz. Wischen: verschieben (schrittweise pro Zelle)
 * - Wischen nach unten: Soft Drop; schnelles Flick nach unten: Hard Drop
 * - Wischen nach oben: Hold
 */
export function attachBoardGestures(el: HTMLElement, handlers: GestureHandlers): void {
  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let startT = 0;
  let lastX = 0;
  let lastY = 0;
  let accX = 0;
  let accY = 0;
  let moved = false;
  let dropped = false;

  const reset = () => {
    pointerId = null;
    accX = 0;
    accY = 0;
    moved = false;
    dropped = false;
  };

  el.addEventListener('pointerdown', (e: PointerEvent) => {
    if (pointerId !== null || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerId = e.pointerId;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    startT = performance.now();
    accX = 0;
    accY = 0;
    moved = false;
    dropped = false;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* optional */
    }
  });

  el.addEventListener('pointermove', (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    const threshold = Math.max(16, handlers.getThreshold());
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) moved = true;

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
    const duration = Math.max(1, performance.now() - startT);
    const totalX = e.clientX - startX;
    const totalY = e.clientY - startY;
    const velocityY = totalY / duration;
    const pointerType = e.pointerType;
    reset();

    if (dropped) return;

    if (pointerType !== 'mouse' || moved) {
      // Kräftiger Flick nach unten → Hard Drop
      if (totalY > 70 && velocityY > 0.55 && Math.abs(totalY) > Math.abs(totalX) * 1.2) {
        handlers.hardDrop();
        return;
      }
      // Wischen nach oben → Hold
      if (totalY < -55 && Math.abs(totalY) > Math.abs(totalX) * 1.2) {
        handlers.hold();
        return;
      }
    }

    // Kurzer Tipp ohne Bewegung → drehen
    if (!moved && Math.abs(totalX) < 14 && Math.abs(totalY) < 14 && duration < 320) {
      handlers.rotateCW();
    }
  };

  el.addEventListener('pointerup', finish);
  el.addEventListener('pointercancel', finish);
  el.addEventListener('lostpointercapture', (e: PointerEvent) => {
    if (e.pointerId === pointerId) reset();
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
