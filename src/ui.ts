import { CAPTIONS, type Shot } from './film/timeline';
import { COND, type Cond } from './render/post';

const el = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };

const safe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(https?:\/\/[^\s|)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
function page(md: string) {
  return md.replace(/\r/g, '').split(/\n{2,}/).map((b) => {
    if (b.startsWith('#')) { const n = b.match(/^#+/)![0].length; return `<h${n + 1}>${safe(b.slice(n + 1))}</h${n + 1}>`; }
    if (b.startsWith('|')) return `<ul>${b.split('\n').slice(2).map((r) => { const [a, u, l, c] = r.split('|').slice(1, -1).map((x) => safe(x.trim())); return `<li><b>${a}</b><span>${u}</span><span>${l}</span><span>${c}</span></li>`; }).join('')}</ul>`;
    return `<p>${safe(b)}</p>`;
  }).join('');
}

export class UI {
  open = el(`<section class="layer scrim open on"><div class="in"><h1>See Through Their Eyes</h1>
    <div class="load" role="progressbar" aria-label="Loading"><p>Building the street</p><i><b></b></i></div>
    <div class="acts" hidden><button class="play" data-go="play">Play film</button><button class="link" data-go="explore">Explore</button></div></div></section>`);
  film = el('<section class="layer scrim film" aria-live="polite"><div class="cap"><h2></h2><p></p></div></section>');
  end = el(`<section class="layer end"><div class="in"><p class="big">At least 2.2 billion people live with a vision impairment.</p>
    <p class="mid">At least 1 billion of those cases could have been prevented or still need care.</p>
    <p class="sm src">Source: World Health Organization, 2026</p><p class="sm">Artistic simulations. Everyone sees differently.</p><p class="sm">Made by Abdsaed with Claude Opus 5.6</p>
    <div class="acts"><button class="link" data-go="again">Watch again</button><button class="link" data-go="explore">Explore</button></div><button class="small" data-go="credits">Credits</button></div></section>`);
  credits = el('<dialog class="credits" aria-label="Credits"><button class="close" data-go="closecredits">Close</button><div class="text"></div></dialog>') as HTMLDialogElement;
  exp = el(`<section class="layer scrim exp"><button class="back" data-go="home">Back</button><div class="cap"><h2></h2><p></p></div>
    <div class="bar" role="slider" tabindex="0" aria-label="Compare clear sight with the condition" aria-valuemin="0" aria-valuemax="100"></div><span class="side a">Clear sight</span><span class="side b"></span>
    <nav class="names" aria-label="Conditions">${COND.map((c) => `<button data-c="${c}" aria-pressed="false">${CAPTIONS[c][0]}</button>`).join('')}</nav></section>`);
  tools = el('<div class="tools"><button data-go="skip" hidden>Exit</button><button data-go="mute" aria-pressed="false">Mute</button></div>');
  private last: Cond | null = null;

  constructor(go: (a: string) => void, pick: (c: Cond) => void, drag: (x: number) => void) {
    document.body.append(this.film, this.exp, this.end, this.open, this.tools, this.credits);
    this.credits.addEventListener('click', (e) => { if (e.target === this.credits) this.credits.close(); });
    document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-c]'); if (b) b.dataset.c ? pick(b.dataset.c as Cond) : go(b.dataset.go ?? 'play'); });
    const move = (e: PointerEvent) => drag(e.clientX / innerWidth);
    let held = false;
    addEventListener('pointerdown', (e) => { if (!this.exp.classList.contains('on') || (e.target as HTMLElement).closest('button')) return; held = true; move(e); });
    addEventListener('pointermove', (e) => { if (held) move(e); });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { held = false; });
  }
  // The credits file itself, so the page and the project never disagree
  async openCredits() {
    const box = this.credits.querySelector('.text')!;
    if (!box.childElementCount) box.innerHTML = page((await import('../CREDITS.md?raw')).default);
    this.credits.showModal(); this.credits.scrollTop = 0;
  }
  progress(k: number) { const l = this.open.querySelector('.load'); if (!l) return; l.querySelector('b')!.style.transform = `scaleX(${k})`; l.setAttribute('aria-valuenow', String(Math.round(k * 100))); }
  // Small print for testing, only with ?info=1
  info() { const e = el('<div class="info" aria-hidden="true"></div>'); document.body.append(e); return e; }
  // For iPhones that cannot be asked to play in Silent mode
  note() { document.querySelector('.note')?.remove(); const e = el('<p class="note" role="status">Turn off Silent mode for sound</p>'); e.addEventListener('animationend', () => e.remove()); document.body.append(e); }
  ready() { this.open.querySelector('.load')?.remove(); this.open.querySelector<HTMLElement>('.acts')!.hidden = false; document.body.classList.add('live'); }
  private still() { const at = import.meta.env.BASE_URL; return document.querySelector('.still') ?? el(`<picture class="still"><source media="(orientation: portrait)" srcset="${at}still_tall.webp"><img src="${at}still.webp" alt="A still from the film: the sunny market street, with its fruit stall"></picture>`); }
  // Fetched ahead, so the still is there at once when it is needed
  ahead() { void fetch(`${import.meta.env.BASE_URL}still${innerHeight > innerWidth ? '_tall' : ''}.webp`).then((r) => r.blob()).catch(() => {}); }
  // The 3D is built once more: the still stands in, with the line that shows how far it is
  wait() {
    const s = this.still(), c = document.querySelector('canvas'); if (c) c.replaceWith(s); else if (!s.isConnected) document.body.prepend(s);
    document.body.classList.remove('live'); this.open.querySelector('.sorry')?.remove(); this.open.querySelector('.load')?.remove(); this.open.querySelector<HTMLElement>('.acts')!.hidden = true;
    this.open.querySelector('.in')!.append(el('<div class="load" role="progressbar" aria-label="Loading"><p>One moment, the street is coming back</p><i><b></b></i></div>')); this.tools.classList.remove('on'); this.show(this.open);
  }
  // The picture fades in over the still
  back() { const s = document.querySelector('.still'); if (s) setTimeout(() => s.remove(), 1600); }
  // No 3D here: a still from the film, a few words, and nothing to press that could not work
  // Where it did work and the memory ran out, there is a button that tries once more
  fail(again?: () => void) {
    if (this.open.querySelector('.sorry')) return;
    const s = this.still(), c = document.querySelector('canvas'); if (c) c.replaceWith(s); else if (!s.isConnected) document.body.prepend(s);
    this.open.querySelector<HTMLElement>('.acts')!.hidden = true; this.open.querySelector('.load')?.remove();
    const say = el(`<div class="sorry" role="alert"><p>${again ? 'The 3D film stopped, probably because this phone or tablet is short of memory. Closing other apps helps.' : 'The 3D film could not start here, so this is a still from it. Try reloading the page, or open it in an up-to-date Chrome, Edge or Safari.'}</p></div>`);
    if (again) { const b = el('<button class="play">Try again</button>'); b.addEventListener('click', (e) => { e.stopPropagation(); again(); }); say.append(b); }
    this.open.querySelector('.in')!.append(say);
    this.tools.classList.remove('on'); this.show(this.open);
  }
  show(...on: HTMLElement[]) { if (!on.includes(this.film)) document.querySelector('.note')?.remove(); for (const l of [this.open, this.film, this.exp, this.end]) l.classList.toggle('on', on.includes(l)); }
  caption(s: Shot) {
    if (s.cap && s.cap !== this.last) { this.last = s.cap; const [a, b] = CAPTIONS[s.cap]; this.film.querySelector('h2')!.textContent = a; this.film.querySelector('p')!.textContent = b; }
    this.film.style.opacity = String(s.capK);
  }
  condition(c: Cond) {
    const [a, b] = CAPTIONS[c];
    this.exp.querySelector('h2')!.textContent = a; this.exp.querySelector('p')!.textContent = b; this.exp.querySelector('.side.b')!.textContent = a;
    this.exp.querySelectorAll<HTMLElement>('[data-c]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.c === c)));
  }
  split(x: number) {
    for (const q of ['.bar', '.side.a', '.side.b']) (this.exp.querySelector(q) as HTMLElement).style.left = `${x * 100}%`;
    this.exp.querySelector('.bar')!.setAttribute('aria-valuenow', String(Math.round(x * 100)));
    (this.exp.querySelector('.side.a') as HTMLElement).style.opacity = x < 0.16 ? '0' : '1'; (this.exp.querySelector('.side.b') as HTMLElement).style.opacity = x > 0.78 ? '0' : '1';
  }
}
