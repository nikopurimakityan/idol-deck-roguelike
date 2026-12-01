import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Tailwind CSS v4 は PostCSS ではなく Vite プラグインとして読み込む
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
