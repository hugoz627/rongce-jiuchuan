export interface Settings {
  musicVol: number;
  sfxVol: number;
  speed: 1 | 2 | 4 | 8;
  quality: 'low' | 'medium' | 'high';
  showFps: boolean;
  tutorialDone: boolean;
  autoSave: boolean;
}
export const DEFAULT_SETTINGS: Settings = { musicVol: 0.5, sfxVol: 0.7, speed: 1, quality: 'high', showFps: false, tutorialDone: false, autoSave: true };
const KEY = 'rongce.settings';

export function loadSettings(): Settings {
  try {
    const t = localStorage.getItem(KEY);
    if (!t) return { ...DEFAULT_SETTINGS };
    const o = JSON.parse(t);
    return { ...DEFAULT_SETTINGS, ...o };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 忽略 */ }
}
