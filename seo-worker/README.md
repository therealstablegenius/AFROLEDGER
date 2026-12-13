# AfroLedger SEO Worker

Isolated public-only Worker for the Economic Restoration page. No member or authentication routes, no personal data, no blockchain changes.

## Build and deploy
From repository root: `node seo-worker/build.mjs && npx wrangler deploy --config seo-worker/wrangler.toml`.
Recommended Cloudflare Git build root: `seo-worker`. Build command: `npm run build`. Deploy command: `npm run deploy`. The build copies the page from the sibling `docs` directory in the checkout. This isolates the Worker from the blockchain npm dependency tree. The original repository-root configuration is also supported after the macOS-only optional fsevents lockfile correction; if the platform still tries to install the root dependencies, set its build root to `seo-worker`. Requires an authorized Cloudflare account and Workers access. Preview URLs use noindex.

After confirming the existing afroledger.org domain is a proxied zone controlled by the same account and that no conflicting route exists, enable only the three commented routes in wrangler.toml, or add them in the dashboard. Do not replace root DNS, existing origin, catch-all routes, robots.txt, or sitewide sitemap. If the site is managed by a separate hosting platform, coordinate routing with its owner instead.

## Verify production
- GET /economic-restoration: 200, full HTML and canonical https://afroledger.org/economic-restoration.
- GET /economic-restoration/: 301 to canonical.
- HEAD /economic-restoration: 200, no body.
- GET /sitemap-economic-restoration.xml: 200 XML containing canonical URL.
- Check existing home, member and authentication routes are unchanged.
- Validate structured data and submit the separate sitemap in verified Google Search Console and Bing Webmaster Tools. Link the page from the live site navigation. No search ranking or indexing is guaranteed.
- Rollback: remove only the three new Worker route mappings; leave existing site intact.
