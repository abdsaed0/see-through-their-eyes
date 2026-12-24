import { Player } from './audio/player';

// An iPhone in Silent mode mutes a page unless the page says that it plays a film
const session = () => (navigator as { audioSession?: { type: string } }).audioSession;
// Older iPhones cannot be told, so there the person has to know
export const silentNote = (ua = navigator.userAgent) => /iPhone|iPod/.test(ua) && !session();

export class Sound extends Player {
  // Called by the tap on Play film, before anything sounds
  wake() { const s = session(); if (s) try { s.type = 'playback'; } catch { /* The film plays on without it */ } super.wake(); }
}
