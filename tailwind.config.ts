/* =============================================
   栞 Shiori - 样式重构后备方案
   主要修改点：globals.css + tailwind.config.ts
   ============================================= */

import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/app/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '1rem',
      screens: {
        '2xl': '1400px',
        '3xl': '1600px',
        '4xl': '1840px',
      },
    },
    extend: {
      screens: {
        '3xl': '1600px',
        '4xl': '1920px',
      },
      colors: {
        // 保留原有日系色板
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        fuji: {
          50: '#F6F4FC',
          100: '#EAE5F6',
          200: '#D3CAED',
          300: '#B7A9DF',
          400: '#9A87CE',
          500: '#7D66BE',
          600: '#6451A2',
          700: '#4F4081',
          800: '#3A2F5F',
          900: '#261F40',
        },
        sakura: {
          50: '#FDF5F7',
          100: '#FAE6EC',
          200: '#F4CBD7',
          300: '#EDA9BC',
          400: '#E8A4B3',
          500: '#DF7A93',
          600: '#C25C7A',
          700: '#9C4762',
          800: '#70324A',
          900: '#491E30',
        },
        matcha: {
          50: '#F3F8F2',
          100: '#E1EEDE',
          200: '#C2DDBD',
          300: '#9EC798',
          400: '#7CB176',
          500: '#5E9957',
          600: '#497A45',
          700: '#3A6137',
          800: '#2B4829',
          900: '#1C2E1B',
        },
        kinari: {
          50: '#FDFCF8',
          100: '#FAF7EE',
          200: '#F4EFDD',
          300: '#EBE2C3',
          400: '#DDCE9F',
          500: '#CBB97E',
          600: '#AE9E5E',
          700: '#8B7E46',
          800: '#645A31',
          900: '#403A1F',
        },
        sumi: {
          50: '#F4F4F6',
          100: '#E4E4E9',
          200: '#C9C9D2',
          300: '#9E9EAE',
          400: '#75758A',
          500: '#555569',
          600: '#3E3E50',
          700: '#2C2C3B',
          800: '#1E1E2A',
          900: '#14141D',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        'glow-fuji': '0 0 0 4px rgba(125,102,190,.14), 0 16px 40px -16px rgba(125,102,190,.38)',
        'glow-sakura': '0 0 0 3px rgba(232,164,179,.18), 0 12px 32px -14px rgba(223,122,147,.4)',
        'card-soft': '0 4px 16px -6px rgba(40, 30, 70, 0.08), 0 1px 2px rgba(40, 30, 70, 0.04)',
        'card-float': '0 12px 40px -16px rgba(40, 30, 70, 0.18), 0 2px 6px rgba(40, 30, 70, 0.06)',
        'card-modern': '0 8px 32px -16px rgba(0,0,0,0.12), 0 4px 12px -4px rgba(0,0,0,0.08)',
      },
    },
  },
  plugins: [require('tailwindcss-animate'), require('@tailwindcss/typography')],
};

export default config;
