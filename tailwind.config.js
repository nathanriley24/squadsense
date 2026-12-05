/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#001333', 800: '#0a2148', 700: '#12294f' },
        lime: { DEFAULT: '#9BE815', dark: '#7cc40a' },
        pitch: { DEFAULT: '#3aa655', light: '#7ed491' },
      },
      borderRadius: { card: '20px' },
      boxShadow: { card: '0 8px 30px rgba(0,19,51,0.08)' },
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
}
