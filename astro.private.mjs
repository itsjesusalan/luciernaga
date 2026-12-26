import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// Builds your own journal from local/texture.json into local/site. Git ignores both.
const texture = fileURLToPath(new URL('./local/texture.json', import.meta.url));
if (!existsSync(texture)) {
  throw new Error('No private journal yet. Create one with: npm run weave -- 01.md "five random words here"');
}

export default defineConfig({
  outDir: './local/site',
  vite: { resolve: { alias: { '@texture': texture } } },
});
