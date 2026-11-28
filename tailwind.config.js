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

        // Design system "arcade" (estilo StopotS / Gartic): contornos escuros, cores vivas.
        ink: '#1d1147',
        paper: '#fffaf0',
        grape: {
          50: '#f4f0ff',
          100: '#e6dcff',
          200: '#cdbbff',
          300: '#ae91ff',
          400: '#8f66ff',
          500: '#7440f5',
          600: '#5f2ad6',
          700: '#4a1fb0',
          800: '#35168a',
          900: '#23105f',
        },
        candy: {
          yellow: '#ffd23f',
          green: '#2fd493',
          mint: '#6ef2c5',
          pink: '#ff5c9a',
          blue: '#3ea6ff',
          orange: '#ff9640',
          red: '#ff5468',
        },
      },
      fontFamily: {
        display: ['Fredoka', 'Nunito', 'system-ui', 'sans-serif'],
        sans: ['Nunito', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        // Sombra "dura" (sem blur) que da o visual de botao fisico.
        pop: '0 5px 0 0 #1d1147',
        'pop-sm': '0 3px 0 0 #1d1147',
        'pop-lg': '0 8px 0 0 #1d1147',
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
