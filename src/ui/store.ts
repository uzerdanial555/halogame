/** Small settings kept on this device. Storage can be blocked, so every access is allowed to fail. */
export interface Saved { music: number; sfx: number; muted: boolean; own: boolean; /** vibration, or impact shake where there is none; null until picked */ feel: 'off' | 'light' | 'full' | null; best: number; bestDuo: number; seen: string[] }
const KEY = 'saltrunner.v1', first: Saved = { music: 0.8, sfx: 0.85, muted: false, own: false, feel: null, best: 0, bestDuo: 0, seen: [] };
export const saved: Saved = (() => { try { return { ...first, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>) }; } catch { return { ...first }; } })();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } }
/** True once per key, ever. */
export function firstTime(key: string) { if (saved.seen.includes(key)) return false; saved.seen.push(key); save(); return true; }
