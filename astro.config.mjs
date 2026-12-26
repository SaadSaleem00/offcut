import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [react()],
  build: { inlineStylesheets: 'always' },
  vite: {
    preview: { allowedHosts: ['.trycloudflare.com'] }, // lets a temporary test link reach this computer
    worker: { format: 'es' },
    optimizeDeps: { exclude: ['@jsquash/jpeg', '@jsquash/webp', '@jsquash/oxipng'] },
  },
});
