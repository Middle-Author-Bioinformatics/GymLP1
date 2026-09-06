/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0B0E13', soft: '#141A23', line: '#222C3A', mid: '#1A2230' },
        volt: { DEFAULT: '#C8F531', dark: '#A8D51F', soft: '#F0FBD0' },
        teal: { DEFAULT: '#2FD4C0', dark: '#1FA997' },
        coral: { DEFAULT: '#FF6B4A', dark: '#E14F2E', soft: '#FFE8E2' },
        amber: { DEFAULT: '#FFB020', soft: '#FFF3D6' },
        slate: {
          50: '#F6F7F9',
          100: '#ECEFF3',
          200: '#DEE3EA',
          300: '#C2CAD6',
          500: '#78849A',
          600: '#5C687C',
          700: '#3C4657',
        },
      },
      fontFamily: {
        sans: ['Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11,14,19,0.05), 0 10px 26px -14px rgba(11,14,19,0.22)',
        lift: '0 14px 34px -12px rgba(11,14,19,0.4)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        pop: { '0%': { opacity: '0', transform: 'scale(.96)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        'grow-x': { '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } },
      },
      animation: {
        'fade-up': 'fade-up .35s cubic-bezier(.2,.7,.3,1) both',
        pop: 'pop .22s cubic-bezier(.2,.7,.3,1) both',
        'grow-x': 'grow-x .6s cubic-bezier(.2,.7,.3,1) both',
      },
    },
  },
  plugins: [],
};
