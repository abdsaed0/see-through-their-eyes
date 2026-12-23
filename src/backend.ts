// Which of the two ways of drawing the page uses: WebGPU, or the older WebGL 2
const asked = (k: string) => new URLSearchParams(location.search).has(k);

// Every iPhone and iPad browser, and Safari on Mac. On an iPhone, WebGPU left out the houses, the ground and the people
export function appleBrowser(ua = navigator.userAgent, touch = navigator.maxTouchPoints) {
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  // An iPad can call itself a Mac, but no Mac has a touch screen. Chrome and Edge on a Mac name Chrome; Safari does not
  return /Macintosh/.test(ua) && (touch > 1 || (/AppleWebKit\//.test(ua) && !/Chrom(e|ium)\//.test(ua)));
}
// The address decides first: ?webgl, then ?webgpu
export const webgl = asked('webgl') || (!asked('webgpu') && appleBrowser());
