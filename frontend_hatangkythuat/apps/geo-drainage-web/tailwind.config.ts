import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,css}', '../../packages/theme/src/**/*.{js,ts,jsx,tsx,css}'],
  corePlugins: {
    preflight: false
  },
  important: '#__next',
  plugins: [require('tailwindcss-logical'), require('../../packages/theme/src/@core/tailwind/plugin')],
  theme: {
    extend: {}
  }
}

export default config
