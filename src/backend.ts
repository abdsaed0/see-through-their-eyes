import * as THREE from 'three/webgpu';

// Which of the two ways of drawing the page uses: WebGPU, or the older WebGL 2
const asked = (k: string) => new URLSearchParams(location.search).has(k);

// Every iPhone and iPad browser, and Safari on Mac. On an iPhone, WebGPU left out the houses, the ground and the people
export function appleBrowser(ua = navigator.userAgent, touch = navigator.maxTouchPoints) {
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  // An iPad can call itself a Mac, but no Mac has a touch screen. Chrome and Edge on a Mac name Chrome; Safari does not
  return /Macintosh/.test(ua) && (touch > 1 || (/AppleWebKit\//.test(ua) && !/Chrom(e|ium)\//.test(ua)));
}
// Phones and tablets, by name or because a finger is their main pointer
export const handheld = (ua = navigator.userAgent, touch = navigator.maxTouchPoints) => /iPhone|iPad|iPod|Android/.test(ua) || (/Macintosh/.test(ua) && touch > 1) || matchMedia('(pointer: coarse)').matches;
// The address decides first: ?webgl, then ?webgpu
export const webgl = asked('webgl') || (!asked('webgpu') && appleBrowser());

let drawing: THREE.WebGPURenderer | null = null, leaving = false;
// Loads the page again with WebGL 2 and the rest of the address as it was. It cannot loop: a page drawing with WebGL 2 stops at the first line
export function startAgain() {
  if (leaving || !(drawing?.backend as any)?.isWebGPUBackend) return leaving;
  leaving = true;
  const rest = location.search.slice(1).split('&').filter((p) => p && !/^webg(l|pu)(=|$)/.test(p));
  location.replace(`${location.pathname}?${[...rest, 'webgl'].join('&')}${location.hash}`);
  return true;
}
// three.js writes WebGPU errors, failed shaders and a lost device to one place and then draws on without them. Until the page has loaded, any of them starts it again
export function watch(r: THREE.WebGPURenderer, dead: () => void) {
  drawing = r;
  const lost = r.onDeviceLost; r.onDeviceLost = (i) => { lost.call(r, i); if (!leaving) dead(); };
  THREE.setConsoleFunction((type, message, ...more) => {
    const at = more[0] as { isStackTrace?: boolean; getError(m: string): Error } | undefined;
    console[type](...(at?.isStackTrace ? [at.getError(message)] : [message, ...more])); if (type === 'error') startAgain();
  });
  // Call when loaded; says whether this page is staying
  return () => { drawing = null; THREE.setConsoleFunction(null as never); return !leaving; };
}
