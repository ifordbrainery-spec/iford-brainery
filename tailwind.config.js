/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef0fb', 100: '#dde1f6', 200: '#bcc3ec', 300: '#929ddd', 400: '#6a77c9',
          500: '#4654b4', 600: '#36429c', 700: '#2a347e', 800: '#1e2761', 900: '#141a45',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Malayalam"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
