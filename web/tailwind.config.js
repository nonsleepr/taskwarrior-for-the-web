/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Semantic colors mapped to CSS variables
        background: 'var(--bg-app)',
        surface: 'var(--bg-surface)',
        card: 'var(--bg-card)',
        highlight: 'var(--bg-highlight)',
        
        primary: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        inverted: 'var(--text-inverted)',
        
        border: 'var(--border-color)',
        
        accent: {
          DEFAULT: 'var(--accent-primary)',
          secondary: 'var(--accent-secondary)',
        },

        // Solarized Palette (for specific use cases)
        sol: {
          base03: '#002b36',
          base02: '#073642',
          base01: '#586e75',
          base00: '#657b83',
          base0: '#839496',
          base1: '#93a1a1',
          base2: '#eee8d5',
          base3: '#fdf6e3',
          yellow: '#b58900',
          orange: '#cb4b16',
          red: '#dc322f',
          magenta: '#d33682',
          violet: '#6c71c4',
          blue: '#268bd2',
          cyan: '#2aa198',
          green: '#859900',
        }
      },
      textColor: {
        DEFAULT: 'var(--text-primary)',
      }
    },
  },
  plugins: [],
}