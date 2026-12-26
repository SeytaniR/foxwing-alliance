import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

const gmEnabled = process.env.VITE_GM_MODE === 'true';

export default defineConfig({
  base: './',
  define: {
    __GM_ENABLED__: JSON.stringify(gmEnabled),
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          pixi: ['pixi.js']
        }
      }
    }
  }
});
