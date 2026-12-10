import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Served from https://abhishekwadmare.github.io/bife/ (path is case-sensitive)
export default defineConfig({
  base: '/bife/',
  plugins: [react(), tailwindcss()],
})
