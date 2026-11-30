import { getAudioContext } from '../audio/context';

const UI_SOUND_KEY = 'tuneapp.uiSounds';

let uiGain = { volume: 100, muted: false };

export function setUiSoundGain(volume: number, muted: boolean): void {
  uiGain = { volume, muted };
}

export function uiSoundsEnabled(): boolean {
  try {
    return localStorage.getItem(UI_SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Clique curto de interface. Some se o mudo, o volume ou a opção estiverem desligados. */
export function playUiClick(): void {
  if (!uiSoundsEnabled() || uiGain.muted || uiGain.volume <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const start = ctx.currentTime + 0.01;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(740, start);
    const level = Math.min(0.08, (uiGain.volume / 100) * 0.08);
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.045);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.07);
  } catch {
    // Ignora restricoes do contexto de audio.
  }
}
