import { getAudioContext } from '../audio/context';

interface Note {
  /** Frequencia em Hz. */
  f: number;
  /** Duracao em segundos. */
  d: number;
  /** Atraso de inicio em segundos. */
  t?: number;
  type?: OscillatorType;
  /** Ganho relativo (0..1). */
  g?: number;
}

function playNotes(notes: Note[], volumePercent: number, isMuted: boolean): void {
  if (isMuted || volumePercent <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

    const master = Math.min(0.3, (volumePercent / 100) * 0.3);
    const origin = ctx.currentTime + 0.01;

    for (const note of notes) {
      const start = origin + (note.t ?? 0);
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = note.type ?? 'sine';
      oscillator.frequency.setValueAtTime(note.f, start);

      gain.gain.setValueAtTime(master * (note.g ?? 1), start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.d);

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + note.d + 0.02);
    }
  } catch {
    // Ignora restricoes do contexto de audio.
  }
}

export function playTickSound(volume: number, isMuted: boolean): void {
  playNotes([{ f: 520, d: 0.09 }], volume, isMuted);
}

export function playGoSound(volume: number, isMuted: boolean): void {
  playNotes([{ f: 880, d: 0.22 }], volume, isMuted);
}

/** Whoosh curto ao trocar de etapa/tela. */
export function playTransitionSound(volume: number, isMuted: boolean): void {
  playNotes(
    [
      { f: 360, d: 0.08, type: 'triangle', g: 0.5 },
      { f: 540, d: 0.1, t: 0.05, type: 'triangle', g: 0.5 },
    ],
    volume,
    isMuted
  );
}

/** Batida grave de tensao nos ultimos segundos. */
export function playHeartbeatSound(volume: number, isMuted: boolean): void {
  playNotes(
    [
      { f: 70, d: 0.16, g: 1.3 },
      { f: 60, d: 0.2, t: 0.14, g: 1 },
    ],
    volume,
    isMuted
  );
}

/** Brilho curto quando a revelacao da faixa aparece. */
export function playRevealSound(volume: number, isMuted: boolean): void {
  playNotes(
    [
      { f: 1046.5, d: 0.12, type: 'triangle', g: 0.4 },
      { f: 1568, d: 0.2, t: 0.08, type: 'triangle', g: 0.35 },
    ],
    volume,
    isMuted
  );
}

const MAJOR_SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];

export function playCorrectSound(volume: number, isMuted: boolean, streak = 1): void {
  const count = Math.max(2, Math.min(4, 1 + streak));
  const steps = [0, 2, 4, 7].slice(0, count);
  playNotes(
    steps.map((step, i) => ({ f: MAJOR_SCALE[step], d: 0.16, t: i * 0.07 })),
    volume,
    isMuted
  );
}

export function playWrongSound(volume: number, isMuted: boolean): void {
  playNotes(
    [
      { f: 220, d: 0.18, type: 'sawtooth', g: 0.6 },
      { f: 165, d: 0.3, t: 0.12, type: 'sawtooth', g: 0.6 },
    ],
    volume,
    isMuted
  );
}

export function playComboSound(volume: number, isMuted: boolean, level: number): void {
  const length = Math.max(3, Math.min(MAJOR_SCALE.length, level + 2));
  playNotes(
    MAJOR_SCALE.slice(0, length).map((f, i) => ({ f, d: 0.12, t: i * 0.05, type: 'triangle' })),
    volume,
    isMuted
  );
}

export function playFinishSound(volume: number, isMuted: boolean, win: boolean): void {
  if (win) {
    playNotes(
      [0, 2, 4, 7, 4, 7].map((step, i) => ({
        f: MAJOR_SCALE[step % MAJOR_SCALE.length],
        d: i === 5 ? 0.5 : 0.18,
        t: i * 0.12,
        type: 'triangle' as OscillatorType,
      })),
      volume,
      isMuted
    );
  } else {
    playNotes(
      [
        { f: 392, d: 0.25, type: 'triangle' },
        { f: 330, d: 0.25, t: 0.2, type: 'triangle' },
        { f: 262, d: 0.45, t: 0.4, type: 'triangle' },
      ],
      volume,
      isMuted
    );
  }
}
