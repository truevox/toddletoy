# ToddleToy — Part of the Bitstream Family

Owner direction (2026-12-30): complete basic Toddler Sandbox remains free; independent extra toys are optional paid upgrades. No tiers within the original toy. ToddleToy is a toy, not a game. No ads, child accounts, scores, streaks, artificial goals, engagement pressure or child-facing sales prompts.

## Offer

Proposed launch bundle: ToddleToy Plus, one-time US $4.99 (price not configured; review taxes/fees and localized pricing). Includes Solar System, World Globe and Atoms. Additional toys and expanded parent customization are proposed, not a promise of unlimited future content. Music Box, Train Set, Blocks, Water Table, Magnet Table, Garden, Machines, Light Table, Weather Box, and Family Album remain later proposals. Family photos/voice data require separate privacy and safety review.

## Current state

All four toys remain available on the public web preview. The catalog and router enforce availability for a supplied edition in tests; this is not an entitlement security boundary. No runtime commercial flag, no browser storage purchase bit, no payment calls, no receipt upload, and no new user data collection. Product UI must show only available toys; any purchasing or restoring belongs in a clearly adult-facing settings area and requires an explicit adult action. Never send a child from a locked toy card to checkout. Keep existing web preview until a working purchase path and approved transition; don't break users' offline installs silently.

## Release gates

1. Android debug and unsigned AAB compiled in PR #21 (run 52867702682); signed app, production certificate/DAL, device QA and closed test pending.
2. Evaluate Play Billing through the TWA / Digital Goods API and browser compatibility against current official requirements; use Play's required billing for in-app digital goods. Do not place an external web payment button in Play distribution without confirmed policy eligibility. Parent buys, cancels, restores and views ownership in adult area. No child identity/account required by ToddleToy.
3. Store product ID proposed `toddletoy_plus`; confirm once before creating. Verify purchase tokens using trusted backend and platform API, acknowledge only valid purchases, handle pending/cancel/refund/revocation and restore. Never trust an editable local flag. Cache a signed offline grant on device with an explicit refresh/revocation design and grace for offline use; avoid expiry that strands a paid family on a trip. Separate Play and web entitlements until cross-platform restoration is designed. Do not store payment details or child activity. Verify legal/account implications before choosing web checkout or linking identities.
4. Public MIT repository: already released source stays MIT. This boundary is product UX, not DRM. A paid convenience/distribution offering is possible, but anyone with existing MIT source may retain/fork it. Any separate proprietary future assets/licensing requires owner decision and third-party rights review, not unilateral relicensing.
5. Separate ToddleToy privacy notice, review browser/system TTS handling, Cloudflare exclusion and hosting, store declarations and purchase processing. Keep BsB privacy policy untouched.
6. Test full Free sandbox, Plus purchase/restore/cancel/refund, restricted direct URLs, offline use, browser history, no child prompts, mobile layout, screen readers, no regressions. Release only after adult purchase path and actual device evidence.

## Parent-facing announcement

ToddleToy — Little fingers. Big discoveries. Part of the Bitstream Family.

A toy box, not a game. Explore shapes, letters, numbers, the Solar System, the World Globe and atoms in our free web preview. No ads, scores or accounts. Designed for curious young children with a grown-up nearby. The complete Toddler Sandbox will stay free; additional toys will become optional paid expansions after launch.

https://toddletoy.bitstreambluffs.com/

## Verification (v2.26.0)

- 17 focused Jest tests passed (toy access, selector, parent-exit routing). ESLint passed. Clean `npm ci` resolved stale dependency installation; production Vite build and 36 desktop/mobile Chromium selector tests passed. Full regression CI and physical-device checks remain pending.
- Android PR #21 compile/package run [52867702682](https://github.com/truevox/toddletoy/actions/runs/52867702682) passed for commit `aff3c7b` (pre-branding wrapper). Artifact contains 4,965,548-byte debug APK and 3,608,717-byte unsigned release AAB. Permission report lists only the package-scoped dynamic receiver permission; this does not audit browser data handling or future billing libraries.
- Official billing reference: https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing (checked 2026-12-30). TWA requires Android Browser Helper billing support, Digital Goods API and Payment Request API; backend verification and acknowledgement, with no consumption for permanent Plus ownership. Merchant linkage, listing/testing track, products and verified DAL must exist before end-to-end purchases. Use store-localized price from product details, not hardcoded US display.
- Official testing and Families requirements: https://support.google.com/googleplay/android-developer/answer/14151465 and https://support.google.com/googleplay/android-developer/answer/9893335 . New personal accounts must meet the 12-continuous-testers/14-day gate before applying for production access. Actual account eligibility unverified. Adult-facing commerce must satisfy Families monetization rules. A hold-to-exit gesture is not purchase authentication.


## Billing adapter (v2.26.1)

`src/commerce/PlayBilling.js` implements the Google Play Digital Goods / Payment Request boundary, with injected trusted verification and acknowledgement. It retrieves the store price, filters restoration to the proposed Plus SKU, distinguishes pending/cancelled/unavailable/unknown from definitive non-ownership, rejects malformed verification, never consumes a permanent purchase, and prevents concurrent checkout. The adult controller must preload details and invoke buy directly from an adult-authorized action. It is not connected to production UI or backend; no automatic checkout or entitlement grant. The SKU is a proposed ID, not a created listing. Seven focused adapter tests plus seven existing toy-access tests pass. No actual store calls were made.

Next: configure merchant/app/products and verified DAL, select currently supported native Play Billing integration, implement trusted server token verification/acknowledgement and signed offline grants, then adult-only UX and license-test purchase/restore/refund. Do not pretend the adapter or client-side availability policy is DRM.


## Verification core (v2.26.2)

Server-only `server/commerce/PlayVerifier.js` and `AndroidPublisher.js` implement the fixed package/SKU verification and acknowledgement boundary using the official Google Publisher GET and acknowledge APIs. Pending, cancelled, consumed, mismatched and malformed records cannot grant ownership. Durable idempotent fulfillment must precede acknowledgement; unknown upstream failures are not revocations. No actual OAuth credential, HTTP endpoint, database, account/device binding, signed offline grant or deployed payment service yet. Do not deploy an anonymous bearer-token redemption endpoint: require a reviewed ownership/replay model, a transactional entitlement store and revocation handling before granting any paid access. No new child data collection.

References: https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.products/get ; https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.products/acknowledge ; https://developer.android.com/google/play/billing/security .
