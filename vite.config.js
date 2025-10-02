import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// This configuration explicitly tells Rollup/Vite how to treat the Firebase modular imports.
// It marks the Firebase packages as "external," ensuring the bundler treats them correctly
// which resolves the "Could not resolve 'firebase/...' import" errors.

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      external: [
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
      ],
    },
  },
})
