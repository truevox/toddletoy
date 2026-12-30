# ToddleToy Bitstream Bluffs soft-launch route

The Netlify production site at https://toddletoy.sledhead.ing remains the build source and existing URL. This small Worker exposes the same app at https://toddletoy.bitstreambluffs.com/ using the existing proxied wildcard DNS. It forwards only GET/HEAD to a fixed origin, strips visitor cookies, authorization, referrer and query strings from upstream requests, and disables Worker observability. Normal hosting/CDN processing still applies. No analytics or child data collection added. Local saves/settings are origin-specific and do not migrate automatically.

Test: `node --test cloudflare/index.test.mjs`. Deploy with an authorized Wrangler installation: `wrangler deploy --config cloudflare/wrangler.jsonc`. No other routes or DNS records need changes. Rollback: remove only the `toddletoy.bitstreambluffs.com/*` Worker route and leave the Netlify site untouched. This is a soft-launch facade, not the Android package or a privacy-policy audit. A direct Netlify domain alias can replace it later with appropriate DNS/Netlify permissions.

The Worker adds `Cache-Control: no-transform` to prevent Cloudflare zone-wide automatic browser analytics injection (Cloudflare Web Analytics FAQ). CDN and hosting request processing still occurs; the control does not disable ordinary edge logs. Do not change analytics on other hostnames.

CSP additionally limits executable scripts and app fetch connections to the same origin. An explicit per-host Web Analytics exclusion is still recommended in the Cloudflare dashboard; edge-injected markup and network-error reporting headers may still exist.
