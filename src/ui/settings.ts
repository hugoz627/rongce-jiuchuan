import type { KV } from '../core/save';

export interface Settings {
  musicVol: number;
  sfxVol: number;
  speed: 1 | 2 | 4 | 8;
  quality: 'low' | 'medium' | 'high';
  showFps: boolean;
  tutorialDone: boolean;
  autoSave: boolean;
  idleRemind: boolean; // 月末提醒：亲自管理的城里还有空闲武将
  idleAutoPause: boolean; // 提醒时自动暂停
}
export const DEFAULT_SETTINGS: Settings = { musicVol: 0.5, sfxVol: 0.7, speed: 1, quality: 'high', showFps: false, tutorialDone: false, autoSave: true, idleRemind: true, idleAutoPause: false };
const KEY = 'rongce.settings';

/** 设置的存放处：网页版默认 localStorage，小游戏版在入口处换成 wx 存储 */
let store: KV | null = null;
export function setSettingsStore(kv: KV): void { store = kv; }
const kv = (): KV | null => store ?? (typeof localStorage !== 'undefined' ? localStorage : null);

export function loadSettings(): Settings {
  try {
    const t = kv()?.getItem(KEY);
    if (!t) return { ...DEFAULT_SETTINGS };
    const o = JSON.parse(t);
    return { ...DEFAULT_SETTINGS, ...o };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function saveSettings(s: Settings): void {
  try { kv()?.setItem(KEY, JSON.stringify(s)); } catch { /* 忽略 */ }
}
