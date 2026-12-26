import { cpSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// Builds your own journal into local/site. Everything it uses lives under local/, which Git ignores.
const local = (path) => fileURLToPath(new URL(`./local/${path}`, import.meta.url));
const texture = local('texture.json');
if (!existsSync(texture)) {
  throw new Error('No private journal yet. Create one with: npm run weave -- 01.md "five random words here"');
}
const identity = existsSync(local('identity.json'))
  ? local('identity.json')
  : fileURLToPath(new URL('./src/data/identity.json', import.meta.url));
// Shared links need the public address to show their picture.
const address = JSON.parse(readFileSync(identity, 'utf8')).address?.trim();

export default defineConfig({
  site: address || undefined,
  outDir: './local/site',
  vite: { resolve: { alias: { '@texture': texture, '@identity': identity } } },
  integrations: [{
    name: 'own-pictures',
    hooks: {
      // share.jpg, favicon.svg, and apple-touch-icon.png in local/public replace the public ones.
      'astro:build:done': ({ dir }) => {
        if (existsSync(local('public'))) cpSync(local('public'), fileURLToPath(dir), { recursive: true });
      },
    },
  }],
});
