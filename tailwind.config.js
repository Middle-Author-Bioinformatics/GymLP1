/** @type {import('tailwindcss').Config} */

/**
 * Iron Lion: black steel and red. Three hues only.
 *   red    — the brand, the flame, every primary action
 *   amber  — caution: something needs attention but is not broken
 *   chrome/steel — data, structure, secondary actions
 * Everything else is a shade of black.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#07080A',
        panel: { DEFAULT: '#101217', hi: '#181B22' },
        hair: { DEFAULT: '#23272F', hi: '#333844' },
        chrome: '#DCE3EC',
        steel: {
          100: '#F3F5F8',
          200: '#D9DEE6',
          300: '#B4BBC6',
          400: '#8C94A1',
          500: '#6F7784',
          600: '#565E6A',
          700: '#3A4048',
        },
        red: {
          DEFAULT: '#FF2A36',
          dark: '#E00E1B',
          deep: '#8E0A14',
          300: '#FF7A81',
          soft: '#25090C',
        },
        ember: { DEFAULT: '#FF7A1A', soft: '#251306' },
        amber: { DEFAULT: '#FFB020', soft: '#241A05' },
      },
      fontFamily: {
        sans: ['Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.03) inset, 0 18px 34px -22px rgba(0,0,0,0.9)',
        lift: '0 18px 40px -14px rgba(0,0,0,0.85)',
        flame: '0 0 18px -2px rgba(255,42,54,0.55)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        pop: { '0%': { opacity: '0', transform: 'scale(.96)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        'grow-x': { '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } },
        flicker: {
          '0%,100%': { transform: 'scaleY(1) translateY(0)', opacity: '1' },
          '40%': { transform: 'scaleY(1.06) translateY(-1%)', opacity: '.92' },
          '70%': { transform: 'scaleY(.97) translateY(.5%)', opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up .35s cubic-bezier(.2,.7,.3,1) both',
        pop: 'pop .22s cubic-bezier(.2,.7,.3,1) both',
        'grow-x': 'grow-x .6s cubic-bezier(.2,.7,.3,1) both',
        flicker: 'flicker 2.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
