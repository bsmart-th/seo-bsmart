// The shop's own admin, at /admin/ while `npm run dev` is running. It edits the files in src/content directly,
// so the built site stays static and has no admin or API in it.
//   schema/  what can be edited (one definition drives the forms, the checks and the files)
//   server/  the API behind the forms: content files, uploads, publishing
//   ui/      the pages
import type { AstroIntegration } from 'astro';
import { fileURLToPath } from 'node:url';
import { createApi } from './server/api';

export default function bsmartAdmin(): AstroIntegration {
  let root = process.cwd();
  return {
    name: 'bsmart-admin',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command === 'dev') injectRoute({ pattern: '/admin', entrypoint: './src/admin/ui/AdminPage.astro' });
      },
      'astro:config:done': ({ config }) => {
        root = fileURLToPath(config.root);
      },
      'astro:server:setup': ({ server }) => {
        // Astro answers 404 for URLs without a trailing slash before this runs, so every API URL ends with "/"
        server.middlewares.use('/admin-api', createApi(root));
      },
    },
  };
}
