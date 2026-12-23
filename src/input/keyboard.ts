export interface HeldState {
  left: boolean;
  right: boolean;
  softDrop: boolean;
}

export interface KeyboardActions {
  rotateCW(): void;
  rotateCCW(): void;
  hardDrop(): void;
  hold(): void;
  togglePause(): void;
  primary(): void;
}

/** Tastatursteuerung für Desktop: Pfeiltasten, Space, C, Z, P. */
export function attachKeyboard(source: HeldState, actions: KeyboardActions): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    switch (e.key) {
      case 'ArrowLeft':
        source.left = true;
        e.preventDefault();
        break;
      case 'ArrowRight':
        source.right = true;
        e.preventDefault();
        break;
      case 'ArrowDown':
        source.softDrop = true;
        e.preventDefault();
        break;
      case 'ArrowUp':
      case 'x':
      case 'X':
        e.preventDefault();
        if (!e.repeat) actions.rotateCW();
        break;
      case 'z':
      case 'Z':
      case 'Control':
        e.preventDefault();
        if (!e.repeat) actions.rotateCCW();
        break;
      case ' ':
        e.preventDefault();
        if (!e.repeat) actions.hardDrop();
        break;
      case 'c':
      case 'C':
      case 'Shift':
        if (!e.repeat) actions.hold();
        break;
      case 'p':
      case 'P':
      case 'Escape':
        if (!e.repeat) actions.togglePause();
        break;
      case 'Enter':
        if (!e.repeat) actions.primary();
        break;
      default:
        break;
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowLeft':
        source.left = false;
        break;
      case 'ArrowRight':
        source.right = false;
        break;
      case 'ArrowDown':
        source.softDrop = false;
        break;
      default:
        break;
    }
  };

  const onBlur = () => {
    source.left = false;
    source.right = false;
    source.softDrop = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}
