/**
 * Server-only permanent purchase verification seam.
 * Credentials, durable entitlement storage and HTTP deployment are supplied
 * by the eventual trusted server; this module does not expose an endpoint.
 */
const PACKAGE = 'com.bitstreambluffs.toddletoy';
const PRODUCT = 'toddletoy_plus';
const status = value => ({ status: value });

export function createPurchaseVerifier({ get, acknowledge, fulfill } = {}) {
    return async function verify(request) {
        if (request?.itemId !== PRODUCT || typeof request.purchaseToken !== 'string' ||
            !request.purchaseToken.trim() || request.purchaseToken.length > 4096) {
            return status('not-owned');
        }
        if (![get, acknowledge, fulfill].every(fn => typeof fn === 'function')) return status('unknown');
        const key = { packageName: PACKAGE, productId: PRODUCT, token: request.purchaseToken };
        try {
            const purchase = await get(key);
            if (!purchase || typeof purchase !== 'object') return status('unknown');
            if (purchase.productId !== undefined && purchase.productId !== PRODUCT) return status('not-owned');
            if (purchase.purchaseToken !== undefined && purchase.purchaseToken !== key.token) return status('not-owned');
            if (purchase.purchaseState === 1 || purchase.consumptionState === 1) return status('not-owned');
            if (purchase.purchaseState === 2) return status('pending');
            if (purchase.purchaseState !== 0 || purchase.consumptionState !== 0 ||
                ![0, 1].includes(purchase.acknowledgementState)) return status('unknown');
            // Persist the permanent entitlement idempotently before acknowledging.
            // The production implementation must bind the entitlement to verified
            // ownership, handle replay/refund/revocation, and throw on failed writes.
            await fulfill(key);
            if (purchase.acknowledgementState === 0) await acknowledge(key);
            return status('owned');
        } catch {
            // Never leak raw purchase tokens, credentials or upstream errors.
            // A temporary outage is not evidence of revoked ownership.
            return status('unknown');
        }
    };
}
