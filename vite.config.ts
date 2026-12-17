import react from '@vitejs/plugin-react'
import { offlineServiceWorker } from './scripts/service-worker-plugin.ts'
import { defineConfig } from 'vitest/config'

// `base: './'` makes every link relative, so the app works on GitHub Pages
// under any repository name (https://<user>.github.io/<repo>/).
export default defineConfig({
  base: './',
  plugins: [react(), offlineServiceWorker()],
  server: { host: true }, // lets a phone on the same Wi-Fi open the dev server
  test: { include: ['src/**/*.test.{ts,tsx}'], testTimeout: 20000 },
})
