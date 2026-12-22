import { CAPTIONS, type Shot } from './film/timeline';
import { COND, type Cond } from './render/post';

const el = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };

export class UI {
  open = el(`<section class="layer scrim open on"><div class="in"><h1>See Through Their Eyes</h1>
    <div class="load" role="progressbar" aria-label="Loading"><p>Building the street</p><i><b></b></i></div>
    <div class="acts" hidden><button class="play" data-go="play">Play film</button><button class="link" data-go="explore">Explore</button></div></div></section>`);
  film = el('<section class="layer scrim film" aria-live="polite"><div class="cap"><h2></h2><p></p></div></section>');
  end = el(`<section class="layer end"><div class="in"><p class="big">At least 2.2 billion people live with a vision impairment.</p>
    <p class="mid">At least 1 billion of those cases could have been prevented or still need care.</p>
    <p class="sm src">Source: World Health Organization, 2026</p><p class="sm">Artistic simulations. Everyone sees differently.</p><p class="sm">Made by Abdsaed with Claude Opus 5.6</p>
    <div class="acts"><button class="link" data-go="again">Watch again</button><button class="link" data-go="explore">Explore</button></div></div></section>`);
  exp = el(`<section class="layer scrim exp"><button class="back" data-go="home">Back</button><div class="cap"><h2></h2><p></p></div>
    <div class="bar" role="slider" tabindex="0" aria-label="Compare clear sight with the condition" aria-valuemin="0" aria-valuemax="100"></div><span class="side a">Clear sight</span><span class="side b"></span>
    <nav class="names" aria-label="Conditions">${COND.map((c) => `<button data-c="${c}" aria-pressed="false">${CAPTIONS[c][0]}</button>`).join('')}</nav></section>`);
  tools = el('<div class="tools"><button data-go="skip" hidden>Exit</button><button data-go="mute" aria-pressed="false">Mute</button></div>');
  private last: Cond | null = null;

  constructor(go: (a: string) => void, pick: (c: Cond) => void, drag: (x: number) => void) {
    document.body.append(this.film, this.exp, this.end, this.open, this.tools);
    document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-c]'); if (b) b.dataset.c ? pick(b.dataset.c as Cond) : go(b.dataset.go ?? 'play'); });
    const move = (e: PointerEvent) => drag(e.clientX / innerWidth);
    let held = false;
    addEventListener('pointerdown', (e) => { if (!this.exp.classList.contains('on') || (e.target as HTMLElement).closest('button')) return; held = true; move(e); });
    addEventListener('pointermove', (e) => { if (held) move(e); });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { held = false; });
  }
  progress(k: number) { (this.open.querySelector('.load b') as HTMLElement).style.transform = `scaleX(${k})`; this.open.querySelector('.load')!.setAttribute('aria-valuenow', String(Math.round(k * 100))); }
  ready() { this.open.querySelector('.load')!.remove(); this.open.querySelector<HTMLElement>('.acts')!.hidden = false; document.body.classList.add('live'); }
  fail(msg: string) { this.open.querySelector('.load')!.innerHTML = `<p>${msg}</p>`; }
  show(...on: HTMLElement[]) { for (const l of [this.open, this.film, this.exp, this.end]) l.classList.toggle('on', on.includes(l)); }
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
