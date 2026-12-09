import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output for Cloudflare Pages (build: `npm run build`, output dir: `dist`).
export default defineConfig({
  integrations: [react()],
  output: 'static',
});
