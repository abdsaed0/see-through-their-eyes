// Lets these tools read the street's own ground curve
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.endsWith('.ts') ? n(s + '.ts', c) : n(s, c)) });
const { groundXZ } = await import('../../src/world/layout.ts');
export const groundCm = (x, z) => groundXZ(x / 100, z / 100) * 100;
export { groundXZ };
