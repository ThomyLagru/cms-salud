import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import tailwind from '@astrojs/tailwind';

export default defineConfig({
    image: {
    domains: ['images.unsplash.com'],
  },
  output: 'server',
  adapter: vercel(),
  integrations: [tailwind()],
});
