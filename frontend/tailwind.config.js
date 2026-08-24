/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fraunces"', 'ui-serif', 'Georgia', 'serif'],
        body: ['"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: '#F3F6F4',
        card: '#FFFFFF',
        ink: '#16241F',
        muted: '#5B6B67',
        line: '#DFE7E2',
        primary: {
          50: '#EAF5F2',
          100: '#CFEAE3',
          200: '#A5D8C9',
          300: '#79C2AC',
          400: '#4CA890',
          500: '#2E8C7C',
          600: '#1C7566',
          700: '#145A4F',
          800: '#103F38',
          900: '#0C332C',
        },
        urgency: {
          low: '#3E8E5B',
          lowBg: '#E7F3EB',
          medium: '#B4791A',
          mediumBg: '#FBF0DD',
          high: '#B23F2E',
          highBg: '#FBE7E3',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16, 63, 56, 0.06), 0 4px 16px rgba(16, 63, 56, 0.06)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
    },
  },
  plugins: [],
};
