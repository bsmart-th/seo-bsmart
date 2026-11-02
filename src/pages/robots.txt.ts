import type { APIRoute } from 'astro';

// Staging builds (PUBLIC_NOINDEX=true) block all crawlers.
const noindex = import.meta.env.PUBLIC_NOINDEX === 'true';

export const GET: APIRoute = ({ site }) => {
  const body = noindex
    ? 'User-agent: *\nDisallow: /\n'
    : `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${new URL('sitemap-index.xml', site)}\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
