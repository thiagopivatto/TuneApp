import { CSSProperties, ReactNode } from 'react';
import { ThemeId } from './themes';

/**
 * Decoracao de fundo de cada tema. Tudo e leve (CSS, emoji e SVG pequeno), fica atras do
 * conteudo, nao recebe toque e para de se mexer quando o movimento reduzido esta ligado.
 */

export type SvgName = 'disc' | 'gear' | 'truss' | 'crowd' | 'palm' | 'wave' | 'tonearm' | 'cassette' | 'column';

export type Layer =
  | { k: 'glyph'; g: string; x: number; y: number; s: number; r?: number; a?: string; d?: number; o?: number; c?: string }
  | { k: 'text'; t: string; x: number; y: number; s: number; r?: number; a?: string; d?: number; c?: string }
  | { k: 'box'; c: string; x?: number; y?: number; w?: number; h?: number; r?: number; a?: string; d?: number }
  | { k: 'cls'; c: string }
  | { k: 'bars'; n: number; c?: string }
  | { k: 'svg'; n: SvgName; x: number; y: number; s: number; r?: number; a?: string; d?: number; c?: string; o?: number };

const g = (gl: string, x: number, y: number, s: number, extra: Partial<Extract<Layer, { k: 'glyph' }>> = {}): Layer => ({
  k: 'glyph',
  g: gl,
  x,
  y,
  s,
  ...extra,
});

const LAYERS: Partial<Record<ThemeId, Layer[]>> = {
  vinyl: [
    { k: 'cls', c: 'vinyl-wood' },
    { k: 'svg', n: 'disc', x: 62, y: 38, s: 74, a: 'spin', c: 'opacity-90' },
    { k: 'svg', n: 'disc', x: -22, y: -18, s: 46, a: 'spin-slow', d: -3, o: 0.55 },
    { k: 'svg', n: 'tonearm', x: 70, y: -4, s: 52, a: 'sway', o: 0.9 },
    { k: 'cls', c: 'vignette-warm' },
  ],
  cassette: [
    { k: 'cls', c: 'cassette-stripes' },
    { k: 'svg', n: 'cassette', x: 6, y: 62, s: 40, r: -10, a: 'float', o: 0.9 },
    { k: 'svg', n: 'cassette', x: 70, y: 6, s: 34, r: 12, a: 'float', d: -2, o: 0.85 },
    { k: 'cls', c: 'cassette-deck' },
  ],
  jukebox: [
    { k: 'cls', c: 'jukebox-chrome' },
    { k: 'cls', c: 'jukebox-floor' },
    { k: 'text', t: '♪ Jukebox ♪', x: 55, y: 6, s: 7, r: -4, c: 'neon-sign neon-pink', a: 'flicker' },
    { k: 'text', t: 'Diner', x: 4, y: 12, s: 5, r: 3, c: 'neon-sign neon-cyan', a: 'flicker', d: -1.4 },
    g('✦', 18, 30, 3, { a: 'twinkle' }),
    g('✦', 82, 48, 4, { a: 'twinkle', d: -1 }),
  ],
  fm_radio: [
    { k: 'cls', c: 'fm-wood' },
    { k: 'cls', c: 'fm-dial' },
    { k: 'cls', c: 'fm-knob fm-knob-l' },
    { k: 'cls', c: 'fm-knob fm-knob-r' },
  ],
  studio: [
    { k: 'cls', c: 'studio-foam' },
    { k: 'bars', n: 28, c: 'vu' },
    { k: 'cls', c: 'studio-cables' },
  ],
  stage: [
    { k: 'cls', c: 'stage-beams' },
    { k: 'svg', n: 'truss', x: 0, y: 0, s: 0 },
    { k: 'box', c: 'smoke', x: 6, y: 52, w: 46, h: 30, a: 'drift' },
    { k: 'box', c: 'smoke', x: 52, y: 60, w: 52, h: 34, a: 'drift', d: -5 },
    { k: 'svg', n: 'crowd', x: 0, y: 0, s: 0 },
  ],
  neon: [
    { k: 'cls', c: 'neon-grid' },
    { k: 'box', c: 'neon-ring neon-ring-pink', x: 68, y: 8, w: 30, h: 30, a: 'pulse' },
    { k: 'box', c: 'neon-ring neon-ring-cyan', x: -6, y: 46, w: 22, h: 22, a: 'pulse', d: -1.2 },
  ],
  glass: [
    { k: 'box', c: 'glass-blob glass-blob-a', x: -8, y: -10, w: 52, h: 52, a: 'blob' },
    { k: 'box', c: 'glass-blob glass-blob-b', x: 55, y: 45, w: 56, h: 56, a: 'blob', d: -6 },
    { k: 'box', c: 'glass-blob glass-blob-c', x: 42, y: -12, w: 34, h: 34, a: 'blob', d: -11 },
  ],
  elegant: [{ k: 'cls', c: 'elegant-spot' }, { k: 'cls', c: 'elegant-frame' }],
  equalizer: [
    { k: 'cls', c: 'eq-glow' },
    { k: 'svg', n: 'wave', x: 0, y: 40, s: 100, a: 'wave', c: 'eq-wave eq-wave-a' },
    { k: 'svg', n: 'wave', x: 0, y: 48, s: 100, a: 'wave-rev', c: 'eq-wave eq-wave-b' },
    { k: 'bars', n: 40, c: 'eqbars' },
  ],
  scifi: [
    { k: 'cls', c: 'scifi-stars' },
    { k: 'box', c: 'planet planet-a', x: 72, y: 8, w: 22, h: 22, a: 'float' },
    { k: 'box', c: 'planet planet-b', x: -5, y: 62, w: 34, h: 34, a: 'float', d: -4 },
    { k: 'cls', c: 'scifi-scan' },
  ],
  cartoon: [
    { k: 'cls', c: 'cartoon-dots' },
    g('☁️', 6, 8, 12, { a: 'drift-x' }),
    g('☁️', 60, 18, 9, { a: 'drift-x', d: -8 }),
    g('☀️', 82, 4, 11, { a: 'spin-slow' }),
    g('⭐', 12, 70, 6, { a: 'bounce' }),
    g('🎵', 86, 66, 6, { a: 'bounce', d: -0.7 }),
  ],
  doodle: [
    { k: 'cls', c: 'doodle-paper' },
    g('⭐', 8, 14, 6, { r: -12, a: 'wiggle', c: 'doodle-ink' }),
    g('♪', 84, 22, 8, { r: 10, a: 'wiggle', d: -0.6, c: 'doodle-ink' }),
    g('♫', 14, 72, 7, { r: -8, a: 'wiggle', d: -1, c: 'doodle-ink' }),
    g('➰', 80, 70, 7, { r: 20, c: 'doodle-ink' }),
    { k: 'box', c: 'doodle-marker', x: 58, y: 8, w: 36, h: 5, r: -3 },
    { k: 'box', c: 'doodle-marker doodle-marker-b', x: 4, y: 88, w: 30, h: 4, r: 2 },
  ],
  pixel: [
    { k: 'cls', c: 'pixel-stars' },
    g('👾', 10, 14, 6, { a: 'hop' }),
    g('👾', 80, 30, 5, { a: 'hop', d: -0.6 }),
    { k: 'box', c: 'pixel-cloud', x: 52, y: 8, w: 26, h: 8, a: 'drift-x' },
    { k: 'box', c: 'pixel-cloud', x: 4, y: 58, w: 20, h: 6, a: 'drift-x', d: -9 },
    { k: 'cls', c: 'pixel-ground' },
    { k: 'cls', c: 'crt' },
  ],
  comic: [
    { k: 'cls', c: 'comic-halftone' },
    { k: 'text', t: 'BAM!', x: 6, y: 12, s: 11, r: -10, c: 'comic-burst comic-burst-red', a: 'pop' },
    { k: 'text', t: 'PLAY!', x: 66, y: 56, s: 10, r: 8, c: 'comic-burst comic-burst-blue', a: 'pop', d: -0.8 },
    { k: 'text', t: 'POW!', x: 70, y: 6, s: 8, r: 12, c: 'comic-burst comic-burst-pink', a: 'pop', d: -1.4 },
    { k: 'text', t: '♪ ZOOM!', x: 4, y: 74, s: 8, r: -6, c: 'comic-bubble', a: 'float' },
  ],
  kawaii: [
    { k: 'cls', c: 'kawaii-dots' },
    g('☁️', 6, 10, 11, { a: 'float' }),
    g('🌈', 64, 6, 12, { a: 'float', d: -2 }),
    g('⭐', 84, 40, 6, { a: 'twinkle' }),
    g('🍓', 10, 70, 7, { a: 'bounce' }),
    g('🐰', 80, 70, 8, { a: 'bounce', d: -0.9 }),
    g('♡', 40, 82, 5, { a: 'twinkle', d: -1.2 }),
    g('✨', 28, 22, 4, { a: 'twinkle', d: -0.5 }),
  ],
  zine: [
    { k: 'cls', c: 'zine-paper' },
    { k: 'box', c: 'washi washi-a', x: -3, y: 10, w: 34, h: 6, r: -28 },
    { k: 'box', c: 'washi washi-b', x: 78, y: 82, w: 34, h: 6, r: -30 },
    { k: 'text', t: 'P', x: 4, y: 64, s: 9, r: -8, c: 'ransom ransom-1' },
    { k: 'text', t: 'L', x: 12, y: 68, s: 8, r: 6, c: 'ransom ransom-2' },
    { k: 'text', t: 'A', x: 20, y: 63, s: 9, r: -4, c: 'ransom ransom-3' },
    { k: 'text', t: 'Y', x: 28, y: 69, s: 8, r: 9, c: 'ransom ransom-4' },
    { k: 'text', t: 'NO FUTURE', x: 62, y: 10, s: 4, r: 4, c: 'ransom ransom-5' },
  ],
  metal: [
    { k: 'cls', c: 'metal-steel' },
    { k: 'cls', c: 'metal-rivets' },
    { k: 'cls', c: 'metal-flames' },
    g('☠️', 74, 14, 14, { o: 0.2, a: 'flicker' }),
    g('⛓️', 4, 4, 10, { o: 0.5 }),
    g('⛓️', 90, 4, 10, { o: 0.5 }),
  ],
  medieval: [
    { k: 'cls', c: 'medieval-planks' },
    g('🛡️', 4, 66, 12, { o: 0.9, r: -8 }),
    g('⚔️', 80, 12, 10, { o: 0.8, r: 10 }),
    g('🪕', 82, 66, 10, { o: 0.9, a: 'sway' }),
    g('📜', 6, 8, 8, { o: 0.85, r: -6 }),
    { k: 'box', c: 'wax-seal', x: 44, y: 84, w: 9, h: 9, a: 'pulse' },
  ],
  steampunk: [
    { k: 'cls', c: 'steam-leather' },
    { k: 'svg', n: 'gear', x: -8, y: 54, s: 44, a: 'spin-slow', c: 'brass' },
    { k: 'svg', n: 'gear', x: 22, y: 78, s: 28, a: 'spin-rev', c: 'copper' },
    { k: 'svg', n: 'gear', x: 78, y: -6, s: 36, a: 'spin-rev', c: 'brass' },
    { k: 'svg', n: 'gear', x: 66, y: 16, s: 22, a: 'spin-slow', c: 'copper' },
    { k: 'box', c: 'steam', x: 40, y: 70, w: 16, h: 16, a: 'steam' },
    { k: 'box', c: 'steam', x: 56, y: 76, w: 12, h: 12, a: 'steam', d: -3 },
  ],
  graffiti: [
    { k: 'cls', c: 'graffiti-brick' },
    { k: 'box', c: 'splat splat-pink', x: -6, y: 10, w: 40, h: 40 },
    { k: 'box', c: 'splat splat-cyan', x: 64, y: 48, w: 46, h: 46 },
    { k: 'text', t: 'TUNE', x: 6, y: 70, s: 9, r: -6, c: 'tag tag-yellow' },
    { k: 'text', t: 'GTT', x: 72, y: 12, s: 8, r: 8, c: 'tag tag-green' },
    { k: 'text', t: 'PLAY', x: 52, y: 80, s: 6, r: -3, c: 'tag tag-white' },
    g('📻', 84, 76, 9, { a: 'bounce' }),
  ],
  gothic: [
    { k: 'cls', c: 'gothic-arches' },
    { k: 'svg', n: 'column', x: 2, y: 0, s: 0 },
    g('🕯️', 8, 56, 9, { a: 'flicker' }),
    g('🕯️', 86, 60, 8, { a: 'flicker', d: -0.8 }),
    { k: 'cls', c: 'gothic-staff' },
    g('♪', 30, 20, 6, { o: 0.35, a: 'float' }),
    g('♫', 66, 30, 7, { o: 0.3, a: 'float', d: -2 }),
  ],
  vaporwave: [
    { k: 'cls', c: 'vapor-sun' },
    { k: 'cls', c: 'vapor-grid' },
    g('🌴', 4, 56, 14, { a: 'sway' }),
    g('🌴', 82, 52, 16, { a: 'sway', d: -1.5 }),
    { k: 'cls', c: 'vapor-window' },
  ],
  lofi: [
    { k: 'cls', c: 'lofi-window' },
    { k: 'cls', c: 'lofi-rain' },
    { k: 'cls', c: 'lofi-lamp' },
    g('🪴', 4, 70, 9),
    g('🐈‍⬛', 80, 74, 8, { a: 'breathe' }),
    g('♪', 56, 16, 5, { o: 0.5, a: 'float' }),
    g('🌙', 70, 8, 8, { a: 'twinkle' }),
  ],
  tropical: [
    g('☀️', 82, 3, 16, { a: 'spin-slow' }),
    { k: 'svg', n: 'palm', x: -6, y: -8, s: 44, a: 'sway', r: 20 },
    { k: 'svg', n: 'palm', x: 80, y: 40, s: 40, a: 'sway', r: -20, d: -2 },
    g('🏄', 10, 64, 9, { a: 'bounce' }),
    g('🍍', 46, 72, 7, { a: 'bounce', d: -0.5 }),
    g('🌺', 24, 12, 6, { a: 'float' }),
    { k: 'svg', n: 'wave', x: 0, y: 84, s: 100, a: 'wave', c: 'sea sea-a' },
    { k: 'svg', n: 'wave', x: 0, y: 90, s: 100, a: 'wave-rev', c: 'sea sea-b' },
  ],
  boho: [
    { k: 'cls', c: 'boho-arches' },
    g('🌿', 4, 8, 10, { a: 'sway', r: -10 }),
    g('🪴', 84, 68, 10, { a: 'sway', d: -1 }),
    g('🌵', 70, 14, 7),
    g('🌙', 14, 64, 7, { a: 'twinkle' }),
    { k: 'cls', c: 'boho-macrame' },
  ],
  watercolor: [
    { k: 'cls', c: 'water-paper' },
    { k: 'box', c: 'wash wash-a', x: -10, y: -12, w: 60, h: 56, a: 'blob' },
    { k: 'box', c: 'wash wash-b', x: 50, y: 40, w: 64, h: 62, a: 'blob', d: -8 },
    { k: 'box', c: 'wash wash-c', x: 52, y: -14, w: 40, h: 36, a: 'blob', d: -14 },
  ],
  brutalism: [
    { k: 'box', c: 'brut brut-circle', x: 70, y: 8, w: 22, h: 22, r: 0 },
    { k: 'box', c: 'brut brut-rect', x: 4, y: 64, w: 28, h: 18, r: -6 },
    { k: 'box', c: 'brut brut-tri', x: 80, y: 62, w: 20, h: 20, r: 12 },
    { k: 'box', c: 'brut brut-bar', x: 28, y: 6, w: 34, h: 5, r: 3 },
  ],
  casino: [
    { k: 'cls', c: 'casino-bulbs casino-bulbs-top' },
    { k: 'cls', c: 'casino-bulbs casino-bulbs-bottom' },
    { k: 'text', t: '♠', x: 6, y: 18, s: 9, r: -12, c: 'playing-card', a: 'float' },
    { k: 'text', t: '♥', x: 80, y: 14, s: 9, r: 10, c: 'playing-card playing-card-red', a: 'float', d: -2 },
    { k: 'text', t: '♦', x: 12, y: 66, s: 8, r: 8, c: 'playing-card playing-card-red', a: 'float', d: -4 },
    { k: 'text', t: '♣', x: 84, y: 62, s: 8, r: -8, c: 'playing-card', a: 'float', d: -1 },
    { k: 'box', c: 'chip chip-red', x: 42, y: 78, w: 8, h: 8, a: 'bounce' },
    { k: 'box', c: 'chip chip-gold', x: 52, y: 84, w: 7, h: 7, a: 'bounce', d: -0.6 },
    g('✦', 30, 38, 4, { a: 'twinkle', c: 'gold-star' }),
    g('✦', 70, 34, 3, { a: 'twinkle', d: -0.9, c: 'gold-star' }),
  ],
};

function gearPath(teeth: number): string {
  const cx = 50;
  const cy = 50;
  const outer = 48;
  const inner = 38;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const marks = [
      [a0, inner],
      [a0 + step * 0.2, outer],
      [a0 + step * 0.5, outer],
      [a0 + step * 0.7, inner],
    ];
    for (const [angle, radius] of marks) {
      pts.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
    }
  }
  return `M${pts.join('L')}Z`;
}
const GEAR = gearPath(14);

function wavePath(): string {
  let d = 'M0,20';
  for (let i = 0; i < 8; i++) d += ` q12.5,-18 25,0 t25,0`;
  return d;
}
const WAVE = wavePath();

const CROWD_HEADS = Array.from({ length: 34 }, (_, i) => ({
  x: 3 + i * 5.9 + ((i * 7) % 5),
  y: 14 + ((i * 13) % 9),
  hand: i % 3 === 0,
}));

function Svg({ layer }: { layer: Extract<Layer, { k: 'svg' }> }): ReactNode {
  const place: CSSProperties = layer.s
    ? { left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.s}vmin`, height: `${layer.s}vmin`, opacity: layer.o }
    : {};
  const cls = `decor-item ${layer.a ? `anim-${layer.a}` : ''} ${layer.c ?? ''}`;
  const style: CSSProperties = {
    ...place,
    ...(layer.r !== undefined ? { ['--rot' as string]: `${layer.r}deg` } : {}),
    ...(layer.d !== undefined ? { animationDelay: `${layer.d}s` } : {}),
  };
  switch (layer.n) {
    case 'disc':
      return (
        <svg className={cls} style={style} viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="49" fill="#0d0d0d" />
          {[43, 37, 31, 25].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#2a2a2a" strokeWidth="1.2" />
          ))}
          <path d="M50 4a46 46 0 0 1 40 24" fill="none" stroke="#ffffff22" strokeWidth="4" />
          <circle cx="50" cy="50" r="16" style={{ fill: 'rgb(var(--k-yellow))' }} />
          <circle cx="50" cy="50" r="3" fill="#0d0d0d" />
        </svg>
      );
    case 'tonearm':
      return (
        <svg className={cls} style={style} viewBox="0 0 100 100">
          <circle cx="84" cy="14" r="9" fill="#c9c9c9" stroke="#555" strokeWidth="2" />
          <path d="M84 14 L60 62 L52 70" stroke="#d8d8d8" strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <rect x="46" y="66" width="12" height="8" rx="2" transform="rotate(35 52 70)" fill="#333" />
        </svg>
      );
    case 'gear':
      return (
        <svg className={cls} style={style} viewBox="0 0 100 100">
          <path d={GEAR} fill="currentColor" fillRule="evenodd" />
          <circle cx="50" cy="50" r="26" fill="none" stroke="rgba(0,0,0,.25)" strokeWidth="3" />
          <circle cx="50" cy="50" r="9" fill="rgba(0,0,0,.45)" />
        </svg>
      );
    case 'cassette':
      return (
        <svg className={cls} style={style} viewBox="0 0 100 64">
          <rect x="2" y="2" width="96" height="60" rx="6" fill="#2a2a33" stroke="#111" strokeWidth="2" />
          <rect x="10" y="8" width="80" height="30" rx="3" fill="#fff4d6" />
          <rect x="14" y="12" width="72" height="9" rx="2" fill="none" stroke="#ff4d8d" strokeWidth="1.6" />
          <rect x="22" y="26" width="56" height="9" rx="4.5" fill="#251b3a" />
          <circle cx="34" cy="30.5" r="4" fill="#fff4d6" />
          <circle cx="66" cy="30.5" r="4" fill="#fff4d6" />
          <path d="M22 62 L28 48 H72 L78 62Z" fill="#1b1b22" />
        </svg>
      );
    case 'palm':
      return (
        <svg className={cls} style={style} viewBox="0 0 100 100">
          {[-70, -40, -10, 20, 50, 80, 110].map((angle) => (
            <ellipse
              key={angle}
              cx="50"
              cy="22"
              rx="7"
              ry="32"
              fill="#18a34a"
              stroke="#0b6b2f"
              strokeWidth="1.5"
              transform={`rotate(${angle} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="5" fill="#7a4a1a" />
        </svg>
      );
    case 'wave':
      return (
        <svg
          className={`decor-item decor-wide ${layer.a ? `anim-${layer.a}` : ''} ${layer.c ?? ''}`}
          style={{ top: `${layer.y}%` }}
          viewBox="0 0 200 40"
          preserveAspectRatio="none"
        >
          <path d={`${WAVE} V40 H0Z`} fill="currentColor" fillOpacity="0.35" />
          <path d={WAVE} fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'truss':
      return (
        <svg className="decor-item decor-top truss" viewBox="0 0 200 18" preserveAspectRatio="none">
          <rect y="0" width="200" height="2" fill="currentColor" />
          <rect y="16" width="200" height="2" fill="currentColor" />
          <path
            d={Array.from({ length: 25 }, (_, i) => `M${i * 8} 16 L${i * 8 + 4} 2 L${i * 8 + 8} 16`).join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </svg>
      );
    case 'crowd':
      return (
        <svg className="decor-item decor-bottom crowd" viewBox="0 0 200 40" preserveAspectRatio="none">
          <rect y="30" width="200" height="10" fill="currentColor" />
          {CROWD_HEADS.map((p, i) => (
            <g key={i} fill="currentColor">
              <circle cx={p.x} cy={p.y + 8} r="3.4" />
              <rect x={p.x - 4.6} y={p.y + 12} width="9.2" height="20" rx="4" />
              {p.hand && <rect x={p.x + 3} y={p.y - 6} width="1.8" height="14" rx="0.9" transform={`rotate(14 ${p.x + 3} ${p.y + 8})`} />}
            </g>
          ))}
        </svg>
      );
    case 'column':
      return (
        <svg className="decor-item decor-columns" viewBox="0 0 200 100" preserveAspectRatio="none">
          {[10, 190].map((x) => (
            <g key={x} fill="currentColor">
              <rect x={x - 7} y="0" width="14" height="100" opacity="0.5" />
              <rect x={x - 10} y="0" width="20" height="5" />
              <rect x={x - 10} y="95" width="20" height="5" />
            </g>
          ))}
        </svg>
      );
    default:
      return null;
  }
}

function LayerView({ layer }: { layer: Layer }): ReactNode {
  switch (layer.k) {
    case 'cls':
      return <div className={`decor-layer ${layer.c}`} />;
    case 'bars':
      return (
        <div className={`decor-bars ${layer.c ?? ''}`}>
          {Array.from({ length: layer.n }, (_, i) => (
            <i key={i} style={{ ['--i' as string]: i, ['--n' as string]: layer.n }}>
              <b />
            </i>
          ))}
        </div>
      );
    case 'glyph':
      return (
        <span
          className={`decor-item decor-glyph ${layer.a ? `anim-${layer.a}` : ''} ${layer.c ?? ''}`}
          style={{
            left: `${layer.x}%`,
            top: `${layer.y}%`,
            fontSize: `${layer.s}vmin`,
            opacity: layer.o,
            animationDelay: layer.d !== undefined ? `${layer.d}s` : undefined,
            ['--rot' as string]: `${layer.r ?? 0}deg`,
          }}
        >
          {layer.g}
        </span>
      );
    case 'text':
      return (
        <span
          className={`decor-item decor-text font-display ${layer.a ? `anim-${layer.a}` : ''} ${layer.c ?? ''}`}
          style={{
            left: `${layer.x}%`,
            top: `${layer.y}%`,
            fontSize: `${layer.s}vmin`,
            animationDelay: layer.d !== undefined ? `${layer.d}s` : undefined,
            ['--rot' as string]: `${layer.r ?? 0}deg`,
          }}
        >
          {layer.t}
        </span>
      );
    case 'box':
      return (
        <div
          className={`decor-item ${layer.a ? `anim-${layer.a}` : ''} ${layer.c}`}
          style={{
            left: layer.x !== undefined ? `${layer.x}%` : undefined,
            top: layer.y !== undefined ? `${layer.y}%` : undefined,
            width: layer.w !== undefined ? `${layer.w}vmin` : undefined,
            height: layer.h !== undefined ? `${layer.h}vmin` : undefined,
            animationDelay: layer.d !== undefined ? `${layer.d}s` : undefined,
            ['--rot' as string]: `${layer.r ?? 0}deg`,
          }}
        />
      );
    case 'svg':
      return <Svg layer={layer} />;
    default:
      return null;
  }
}

export function themeLayers(id: ThemeId): Layer[] {
  return LAYERS[id] ?? [];
}

export default function ThemeDecor({ themeId, animated }: { themeId: ThemeId; animated: boolean }) {
  const layers = themeLayers(themeId);
  if (layers.length === 0) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="theme-decor"
      className={`theme-decor decor-${themeId} ${animated ? 'decor-anim' : ''}`}
    >
      {layers.map((layer, index) => (
        <LayerView key={index} layer={layer} />
      ))}
    </div>
  );
}
