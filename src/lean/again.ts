// Notices a page that the browser closed, and remembers for this tab how light the film has to be
const box = { get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* A private window may keep nothing */ } } };
const LIGHT = 'eyes-light', OPEN = 'eyes-open', PLACE = 'eyes-place';
export const LIGHTEST = 2;
// The mark stands while the film is on the screen. A closed page cannot take it away
export const mark = (on: boolean) => box.set(OPEN, on ? '1' : null);
export const remember = (light: number) => box.set(LIGHT, String(light));
// The place to come back to, in case a new start needs a new page
export const keep = (place: object | null) => box.set(PLACE, place && JSON.stringify(place));
export const kept = () => { const p = box.get(PLACE); keep(null); try { return p ? JSON.parse(p) : undefined; } catch { return undefined; } };
export function first(asked: string | null) {
  const was = Number(box.get(LIGHT) ?? 0) || 0, light = Math.max(0, Math.min(LIGHTEST, asked === null ? was + (box.get(OPEN) ? 1 : 0) : Number(asked) || 0));
  if (asked === null) remember(light); return light;
}
