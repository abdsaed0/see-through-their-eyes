// Shared by the people, the street and the sound: a door, a rope, a crate, and when things touch
export const DOOR = { d0: 41.25, w: 1.05, h: 2.2, wall: 2.59, leaf: 2.757, step: 0.146, open: [32.72, 33.62], shut: [35.24, 36.02] } as const;
export const KNOCKS = [29.267, 29.567, 29.867, 30.9, 31.2];
const ease = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * x * (x * (x * 6 - 15) + 10); };
// Swings inward, a little past, and settles
export const doorAt = (t: number) => { const a = (t - DOOR.open[0]) / (DOOR.open[1] - DOOR.open[0]), b = (t - DOOR.shut[0]) / (DOOR.shut[1] - DOOR.shut[0]); return 1.42 * (ease(a * 0.92) - 0.02 * Math.sin(Math.max(0, Math.min(1, a - 0.9)) * 3)) * (1 - ease(b * b * 0.35 + b * 0.65)); };
export const SEA = { x: 1.2, d: 62.3, h: -0.9, wall: [0.55, 63.08, 0.76] } as const;
