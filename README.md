# Pawsome Finds
The link-in-bio store. The site itself is in `public/`.
Every push to `main` deploys to Cloudflare (Worker "shop") through Workers Builds.

Live: https://shop.pawsome-finds-il.workers.dev/

## Statistics
`worker.js` counts visits (by source, e.g. `?utm_source=instagram`), product views and buy clicks, without cookies.
The numbers are at `/stats?k=<STATS_KEY>` (the key is in `wrangler.jsonc`).
