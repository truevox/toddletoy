/** Fixed Google Publisher API transport, server-only. Inject an OAuth provider
 * with Android Publisher scope and appropriate Play Console permissions.
 * No secrets or raw purchase tokens are logged. */
const BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.bitstreambluffs.toddletoy/purchases/products/toddletoy_plus/tokens/';
export function createAndroidPublisher({ accessToken, fetchImpl = globalThis.fetch } = {}) {
    async function call(key, method) {
        if (key?.packageName !== 'com.bitstreambluffs.toddletoy' || key.productId !== 'toddletoy_plus' ||
            typeof key.token !== 'string' || !key.token.trim() || key.token.length > 4096) {
            throw new Error('Invalid purchase identity');
        }
        const credential = await accessToken();
        if (typeof credential !== 'string' || !credential) throw new Error('Publisher credentials unavailable');
        const response = await fetchImpl(BASE + encodeURIComponent(key.token) + (method === 'POST' ? ':acknowledge' : ''), {
            method, redirect: 'error', cache: 'no-store',
            headers: { Authorization: 'Bearer ' + credential, ...(method === 'POST' ? {'Content-Type':'application/json'} : {}) },
            ...(method === 'POST' ? {body:'{}'} : {})
        });
        if (!response.ok) throw new Error('Publisher request unsuccessful');
        if (method === 'GET') return response.json();
    }
    return Object.freeze({get: key => call(key,'GET'), acknowledge: key => call(key,'POST')});
}
