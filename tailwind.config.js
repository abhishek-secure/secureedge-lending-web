/** @type {import('tailwindcss').Config} */
// Brand tokens are shared with the SecureEdge FRMS frontend so both products look the same.
// Change colours here only; components use the brand-* names, never raw hex values.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          red: '#F0424F',
          redDark: '#D81F2C',
          redSoft: '#FDE7E8',
          blue: '#4C7EF3',
          blueSoft: '#E8EFFD',
          green: '#0E9F6E',
          greenSoft: '#E7F8EF',
          orange: '#F97316',
          orangeSoft: '#FFF1E6',
          amber: '#FBBF24',
          amberSoft: '#FEF6E0',
          slate: '#6B7280',
          ink: '#1F2430',
          dim: '#8A90A2',
          border: '#ECEEF3',
          bg: '#F4F5F9',
          panel: '#FFFFFF',
          dark: '#292929',
        },
      },
      borderRadius: { card: '14px' },
      boxShadow: { card: '0 1px 2px rgba(16, 24, 40, 0.04)', modal: '0 25px 60px rgba(15, 23, 42, 0.28)' },
    },
  },
  plugins: [],
}
