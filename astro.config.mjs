import { defineConfig } from 'astro/config';

// The Pages workflow supplies the full public URL, including the repository path.
const url = new URL(process.env.SITE_URL || 'https://asoat.github.io/');

export default defineConfig({
  site: url.origin,
  base: url.pathname,
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
