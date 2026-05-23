/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Dark theme base colors — Bloomberg-inspired neutral palette
        surface: {
          950: '#080c0f',  // deepest background
          900: '#0d1117',  // main background
          800: '#161b22',  // panel background
          700: '#21262d',  // card/widget background
          600: '#30363d',  // border / divider
          500: '#3d444d',  // subtle hover
          400: '#8b949e',  // muted text
          300: '#adbac7',  // secondary text
          200: '#cdd9e5',  // primary text dim
          100: '#e6edf3',  // primary text
        },
        // Accent colors
        primary: {
          DEFAULT: '#2d5be3',
          hover: '#3b6ef6',
          muted: '#1a3a9a',
          subtle: 'rgba(45,91,227,0.12)',
        },
        success: {
          DEFAULT: '#3fb950',
          muted: '#238636',
          subtle: 'rgba(63,185,80,0.10)',
        },
        warning: {
          DEFAULT: '#d29922',
          muted: '#9e6a03',
          subtle: 'rgba(210,153,34,0.12)',
        },
        danger: {
          DEFAULT: '#da3633',
          muted: '#b91c1c',
          subtle: 'rgba(218,54,51,0.12)',
        },
        // Alert severity colors
        severity: {
          low: '#3fb950',
          medium: '#d29922',
          critical: '#da3633',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      fontSize: {
        // Compact sizing for dense data displays
        '2xs': ['10px', '14px'],
        xs: ['11px', '16px'],
        sm: ['12px', '17px'],
        base: ['13px', '18px'],
        md: ['14px', '20px'],
        lg: ['15px', '22px'],
        xl: ['16px', '24px'],
        '2xl': ['18px', '26px'],
        '3xl': ['20px', '28px'],
      },
      spacing: {
        '0.5': '2px',
        '1': '4px',
        '1.5': '6px',
        '2': '8px',
        '3': '12px',
        '4': '16px',
        '5': '20px',
        '6': '24px',
        '8': '32px',
      },
      borderRadius: {
        sm: '3px',
        DEFAULT: '4px',
        md: '5px',
        lg: '6px',
      },
      boxShadow: {
        'panel': '0 1px 3px rgba(0,0,0,0.4), 0 1px 2px rgba(0,0,0,0.3)',
        'panel-hover': '0 4px 6px rgba(0,0,0,0.5)',
        'dropdown': '0 8px 24px rgba(0,0,0,0.6)',
        'inner': 'inset 0 1px 0 rgba(255,255,255,0.04)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.15s ease-out',
        'slide-in': 'slideIn 0.2s ease-out',
        'blink': 'blink 1.2s step-end infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(-4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateX(-8px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
      },
    },
  },
  plugins: [],
}
