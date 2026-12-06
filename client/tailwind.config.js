/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      screens: {
        xs: '360px',
      },
      colors: {
        tce: {
          primary: '#142F50',
          secondary: '#0F766E',
          background: '#F4F7FA',
          card: '#FFFFFF',
          accent: '#D6A84F',
          text: '#263445',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(20, 47, 80, 0.08), 0 4px 12px rgba(20, 47, 80, 0.04)',
        elevated: '0 10px 25px -5px rgba(20, 47, 80, 0.14), 0 8px 10px -6px rgba(20, 47, 80, 0.08)',
      },
    },
  },
  plugins: [],
};
