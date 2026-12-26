import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// Builds your own journal from local/texture.json into local/site. Git ignores both.
const texture = fileURLToPath(new URL('./local/texture.json', import.meta.url));
if (!existsSync(texture)) {
  throw new Error('No private journal yet. Create one with: npm run weave -- 01.md "five random words here"');
}

// Its public address, kept out of Git; shared links need it to show their picture.
const address = fileURLToPath(new URL('./local/address.txt', import.meta.url));
const site = existsSync(address) ? readFileSync(address, 'utf8').trim() : '';

export default defineConfig({
  site: site || undefined,
  outDir: './local/site',
  vite: { resolve: { alias: { '@texture': texture } } },
});
