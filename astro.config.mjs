import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// On GitHub Actions, the address comes from the repository name.
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/');
const isRoot = !repo || repo.toLowerCase().endsWith('.github.io');

export default defineConfig({
  site: owner ? `https://${owner}.github.io` : undefined,
  base: isRoot ? '/' : `/${repo}`,
  // The public site only ever sees the demo texture; astro.private.mjs swaps in your own.
  vite: { resolve: { alias: {
    '@texture': fileURLToPath(new URL('./src/data/texture.json', import.meta.url)),
    '@identity': fileURLToPath(new URL('./src/data/identity.json', import.meta.url)),
  } } },
});
