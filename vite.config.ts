/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // 상대 경로: GitHub Pages 하위 경로나 파일 서버 어디서든 동작
  base: './',
  plugins: [react(), tailwindcss()],
  test: { environment: 'node' },
})
