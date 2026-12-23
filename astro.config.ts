import { fileURLToPath } from 'node:url';
import { defineConfig, envField, fontProviders } from 'astro/config';
import vercel from '@astrojs/vercel';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';

const SITE = process.env.SITE_URL ?? 'https://aqua-iro-archive.vercel.app';
const BUILD_ISO = new Date().toISOString();

export default defineConfig({
  site: SITE,
  output: 'static', // everything prerendered unless a route sets prerender = false
  adapter: vercel({
    // Vercel image optimizer stays OFF (Hobby: 5K transforms/mo). Astro + sharp handle images at build.
    maxDuration: 30,
  }),
  integrations: [
    preact(),
    sitemap({
      filter: (page) => !page.includes('/keeper') && !page.includes('/api/') && !page.endsWith('/gift'),
      serialize: (item) => ({ ...item, lastmod: BUILD_ISO }),
    }),
  ],
  trailingSlash: 'never',
  compressHTML: true, // Astro 7 default is 'jsx'; true keeps inline whitespace predictable for JP/EN mixed text
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  security: { checkOrigin: true }, // CSRF protection for on-demand POSTs (Actions, admin)
  image: { responsiveStyles: true },
  // Fredoka is inlined + preloaded by <Font>. The Japanese families ship ~120 unicode-range slices per weight,
  // so their @font-face CSS is served once from /fonts/jp.css (cached, loaded without blocking render) instead of
  // being inlined into every page. Weights are trimmed to what the design uses.
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Fredoka',
      cssVariable: '--font-fredoka',
      weights: [400, 500, 600, 700],
    },
    {
      provider: fontProviders.google(),
      name: 'Zen Maru Gothic',
      cssVariable: '--font-maru',
      weights: [500, 700],
      subsets: ['latin', 'japanese'],
    },
    {
      provider: fontProviders.google(),
      name: 'Shippori Mincho',
      cssVariable: '--font-mincho',
      weights: [700],
      subsets: ['latin', 'japanese'],
    },
  ],
  env: {
    schema: {
      DATABASE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      DATABASE_URL_UNPOOLED: envField.string({ context: 'server', access: 'secret', optional: true }),
      IP_HASH_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      CRON_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      TURNSTILE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      TURNSTILE_SITE_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
      BETTER_AUTH_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      BETTER_AUTH_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      DISCORD_WEBHOOK_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  vite: {
    build: {
      cssMinify: 'lightningcss',
      // Scripts stay in their own files. A small one written into a page rendered on request (the Keeper) is not in
      // the Content-Security-Policy's list, which scripts/csp-hash.ts makes from the built HTML, so it never runs.
      assetsInlineLimit: (file) => (file.endsWith('.js') ? false : undefined),
    },
    // see src/stubs/empty.js — keeps the build-only bundler out of the serverless function
    resolve: { alias: { rolldown: fileURLToPath(new URL('./src/stubs/empty.js', import.meta.url)) } },
  },
});
