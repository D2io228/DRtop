import type { Synth } from './Synth';
import { drum } from './townVoices';

type Voice = (s: Synth, out: AudioNode, at: number, pitch: number) => number;

/** Many throats at once: vowels that open while the voice climbs, each a little off the others. */
function throng(s: Synth, out: AudioNode, at: number, f: number, voices: number, rise: number, hold: number, bend: number, gain: number): number {
  const { rng } = s;
  let end = at;
  for (let k = 0; k < voices; k++) {
    const own = f * rng.range(0.82, 1.24);
    const when = at + rng.range(0, 0.11);
    const vowel = rng.range(620, 980);
    end = Math.max(end, s.tone(out, when, {
      wave: 'sawtooth', from: own, to: own * bend, glide: rise + hold, gain: gain * rng.range(0.6, 1), rise, hold: hold * rng.range(0.7, 1.1), fall: 0.34,
      vibrato: [rng.range(5, 9), 45], filter: { type: 'bandpass', f: vowel * 0.7, to: vowel * 1.25, q: 1.7 },
    }));
  }
  s.hiss(out, at + 0.02, { color: 'pink', filter: { type: 'bandpass', f: 800, to: 1700, q: 0.8 }, gain: gain * 1.3, rise: rise + 0.04, hold: hold * 0.7, fall: 0.3 });
  return end;
}

/** What is heard of a war before anybody is seen. */
export const WAR_VOICES = {
  /** An army on the march: one heavy step and two light ones, on a drum as wide as a cart. */
  wardrum(s, out, at, p) {
    drum(s, out, at, 58 * p, 1);
    drum(s, out, at + 0.44, 74 * p, 0.5);
    return drum(s, out, at + 0.62, 74 * p, 0.6);
  },
  /** Two lines run at each other. */
  warcry(s, out, at, p) {
    return throng(s, out, at, 172 * p, 6, 0.16, 0.6, 1.34, 0.36);
  },
  /** It is won: three shouts, the last one the longest. */
  cheer(s, out, at, p) {
    throng(s, out, at, 208 * p, 5, 0.05, 0.14, 1.18, 0.34);
    throng(s, out, at + 0.52, 212 * p, 5, 0.05, 0.14, 1.2, 0.36);
    return throng(s, out, at + 1.04, 220 * p, 7, 0.07, 0.62, 1.12, 0.38);
  },
} satisfies Record<string, Voice>;
