const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const CANDY = ['yellow', 'green', 'mint', 'pink', 'blue', 'orange', 'red'];
const rgb = (name) => `rgb(var(${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'spotify-black': '#191414',
        'spotify-green': '#1DB954',

        // Design system "arcade" por padrao; os temas trocam as variaveis CSS (src/themes).
        ink: rgb('--c-ink'),
        paper: rgb('--c-paper'),
        scrim: rgb('--c-scrim'),
        grape: Object.fromEntries(STEPS.map((step) => [step, rgb(`--g-${step}`)])),
        candy: Object.fromEntries(CANDY.map((name) => [name, rgb(`--k-${name}`)])),
      },
      // "white" vira o texto do fundo (fg) ou o cartao (surface), conforme o uso.
      textColor: {
        white: rgb('--c-fg'),
        grape: Object.fromEntries(STEPS.map((step) => [step, rgb(`--t-${step}`)])),
      },
      borderColor: {
        white: rgb('--c-fg'),
        ink: rgb('--c-line'),
      },
      ringColor: {
        white: rgb('--c-fg'),
      },
      backgroundColor: {
        // Cheio = cartao. Transparencia baixa = veu sobre o fundo; alta = cartao translucido.
        white: ({ opacityValue }) => {
          const alpha = Number.parseFloat(opacityValue);
          if (Number.isNaN(alpha)) {
            return `rgb(var(--c-surface) / calc(var(--surface-a, 1) * ${opacityValue ?? 1}))`;
          }
          if (alpha >= 0.5) return `rgb(var(--c-surface) / calc(var(--surface-a, 1) * ${alpha}))`;
          return `rgb(var(--c-fg) / ${alpha})`;
        },
      },
      fontFamily: {
        display: ['var(--font-display)'],
        sans: ['var(--font-body)'],
      },
      borderRadius: {
        '3xl': 'var(--r-3xl)',
        '2xl': 'var(--r-2xl)',
        xl: 'var(--r-xl)',
      },
      boxShadow: {
        // Sombra do tema (dura no arcade; suave, neon ou plana nos outros).
        pop: 'var(--sh-pop)',
        'pop-sm': 'var(--sh-pop-sm)',
        'pop-lg': 'var(--sh-pop-lg)',
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': {
            opacity: '1',
            transform: 'scale(1)',
          },
          '50%': {
            opacity: '0.8',
            transform: 'scale(1.05)',
          },
        },
        'float': {
          '0%, 100%': {
            transform: 'translateY(0)',
          },
          '50%': {
            transform: 'translateY(-10px)',
          },
        },
      },
      backdropBlur: {
        'xs': '2px',
      },
      transitionDuration: {
        '2000': '2000ms',
      },
    },
  },
  plugins: [],
}
