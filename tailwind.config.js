/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#e8eef7', 100: '#c5d4ea', 200: '#9fb8db',
          300: '#789bcc', 400: '#5985c0', 500: '#3a6fb3',
          600: '#2d5a9a', 700: '#1e4280', 800: '#122f66',
          900: '#071c4d',
        },
        teal: {
          50: '#e0f5f1', 100: '#b3e5dc', 200: '#80d4c6',
          300: '#4dc3b0', 400: '#26b59e', 500: '#00a78c',
          600: '#00967d', 700: '#00826b', 800: '#006f59',
          900: '#004e3c',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      height: { '13': '3.25rem' },
    },
  },
  plugins: [],
}
