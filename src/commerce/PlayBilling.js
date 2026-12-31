/**
 * Google Play Digital Goods/Payment Request adapter.
 * Not wired to the toy selector or any production checkout. The caller must
 * supply a trusted backend verifier that validates and acknowledges purchases.
 * No locally asserted premium ownership, token storage, or consumption.
 */
export const PLAY_METHOD = 'https://play.google.com/billing';
export const PLUS_SKU = 'toddletoy_plus';

const status = value => ({ status: value });
const validStates = new Set(['owned', 'not-owned', 'pending']);

export function createPlayBilling({ browser = globalThis, verify } = {}) {
    let service = null;
    let product = null;
    let buying = false;
    const enabled = () => typeof verify === 'function' && typeof browser?.getDigitalGoodsService === 'function';

    async function getService() {
        if (!enabled()) return null;
        if (service) return service;
        try {
            service = await browser.getDigitalGoodsService(PLAY_METHOD);
            return service;
        } catch {
            return null;
        }
    }

    async function verifyToken(purchaseToken) {
        if (typeof purchaseToken !== 'string' || !purchaseToken.trim()) return status('unknown');
        try {
            const result = await verify({ itemId: PLUS_SKU, purchaseToken });
            return status(validStates.has(result?.status) ? result.status : 'unknown');
        } catch {
            // A network failure cannot establish that an existing owner lost access.
            return status('unknown');
        }
    }

    async function details() {
        const goods = await getService();
        if (!goods) return null;
        try {
            const items = await goods.getDetails([PLUS_SKU]);
            product = items.find(item => item.itemId === PLUS_SKU) || null;
            return product;
        } catch {
            product = null;
            return null;
        }
    }

    async function restore() {
        const goods = await getService();
        if (!goods) return status('unavailable');
        try {
            const purchases = await goods.listPurchases();
            const matches = purchases.filter(item => item.itemId === PLUS_SKU);
            if (!matches.length) return status('not-owned');
            const results = await Promise.all(matches.map(item => verifyToken(item.purchaseToken)));
            for (const state of ['owned', 'pending', 'unknown']) {
                if (results.some(result => result.status === state)) return status(state);
            }
            return status('not-owned');
        } catch {
            return status('unknown');
        }
    }

    // The adult-facing controller must fetch product details before offering
    // checkout. Call buy directly from the adult's deliberate click.
    async function buy() {
        if (!enabled() || !service || !product || typeof browser.PaymentRequest !== 'function') {
            return status('unavailable');
        }
        if (buying) return status('busy');
        buying = true;
        try {
            const request = new browser.PaymentRequest(
                [{ supportedMethods: PLAY_METHOD, data: { sku: PLUS_SKU } }],
                { total: { label: 'ToddleToy Plus', amount: product.price } }
            );
            const response = await request.show();
            const result = await verifyToken(response.details?.purchaseToken);
            try {
                await response.complete(result.status === 'owned' ? 'success' :
                    result.status === 'not-owned' ? 'fail' : 'unknown');
            } catch {
                // Verification, not payment-sheet dismissal, determines ownership.
            }
            return result;
        } catch (error) {
            return status(error?.name === 'AbortError' ? 'cancelled' : 'unknown');
        } finally {
            buying = false;
        }
    }

    return Object.freeze({ details, restore, buy });
}
