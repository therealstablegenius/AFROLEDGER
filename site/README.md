# AfroLedger site (afroledger.org)

Source for the afroledger.org homepage files, versioned here on `main` under `site/`.

- `index.html` — page shell, header, and main navigation
- `app.js` — all views, including the homepage hero
- `style.css` — site styles
- `signin.html` / `signin.js` — sign-in page
- `wallet-create.html` / `wallet-create.js` — wallet builder page
- `robots.txt`

## 2026-12-20 nav declutter + hero

- Public navigation cut to 7 primary items (AfroLedger, AfroBook, Jobs Board,
  Church Portal, Kansas City, AfroKoin, Register). Everything else lives under
  a collapsible "More" menu. Staff links (Church Admin, Jobs Editor, Editor)
  stay hidden unless an editor is signed in.
- Hero headline: "Kansas City's Home for Black Community, Careers, and Shared
  History." with CTAs "Join AfroBook Free" and "Explore Kansas City Hub".
- Page title updated to match the headline.

## Deployment note

The live site is the Cloudflare Worker `afroledger-site` (manually deployed,
no git connection). Its static assets were uploaded with Wrangler on
2026-12-14. The account API token available to Muse cannot use the Workers
Assets upload endpoint (401), so the 2026-12-20 files are served live by the
`afroledger-site-pages` route Worker for `/`, `/index.html`, `/app.js`, and
`/style.css`, and the same files are embedded in `afroledger-site` as a
fallback. A future `wrangler deploy` of this folder as the Worker's assets
replaces that arrangement cleanly; the route Worker can then be deleted.
