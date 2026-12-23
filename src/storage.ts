export interface Settings {
  sound: boolean;
  gestures: boolean;
}

const SETTINGS_KEY = 'bauhaus-tetris:settings';
const BEST_KEY = 'bauhaus-tetris:best';

const DEFAULT_SETTINGS: Settings = { sound: true, gestures: true };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : true,
      gestures: typeof parsed.gestures === 'boolean' ? parsed.gestures : true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* Speicher nicht verfügbar (z. B. privater Modus) */
  }
}

export function loadBest(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(Math.floor(score)));
  } catch {
    /* ignorieren */
  }
}
