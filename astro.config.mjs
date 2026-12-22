// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import bsmartAdmin from './src/admin/integration.ts';
import remarkVideo from './src/lib/markdown/remark-video.ts';

export default defineConfig({
  site: 'https://b-smartprint.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // every page stays a static file; only the payment endpoints (src/pages/api/pay) run on Vercel as a function
  adapter: vercel(),
  // a customer's own requests are a private page: not for search engines
  integrations: [sitemap({ filter: (page) => !page.endsWith('/order/labels/requests/') }), bsmartAdmin()],
  markdown: { remarkPlugins: [remarkVideo] },
});
