// Soft-launch facade. Netlify remains the single canonical build origin.
const ORIGIN = 'https://toddletoy.sledhead.ing';
const PUBLIC = 'https://toddletoy.bitstreambluffs.com';
const FORWARD = ['accept', 'accept-language', 'range', 'if-none-match', 'if-modified-since', 'if-range'];
export default {
  async fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
    const incoming = new URL(request.url);
    let visitorScheme;
    try { visitorScheme = JSON.parse(request.headers.get('cf-visitor') || '{}').scheme; } catch {}
    if (incoming.protocol !== 'https:' || visitorScheme === 'http' || request.headers.get('x-forwarded-proto') === 'http') return Response.redirect(PUBLIC + incoming.pathname + incoming.search, 308);
    const target = new URL(ORIGIN);
    target.pathname = incoming.pathname;
    // Static app: no need to disclose visitor query strings to the upstream.
    const headers = new Headers();
    for (const name of FORWARD) if (request.headers.has(name)) headers.set(name, request.headers.get(name));
    let upstream;
    try { upstream = await fetch(target, {method: request.method, headers, redirect: 'manual'}); }
    catch { return new Response('Toy box temporarily unavailable.', {status: 502}); }
    const result = new Headers(upstream.headers);
    result.delete('set-cookie');
    result.delete('set-cookie2');
    result.set('referrer-policy', 'no-referrer');
    // Prevent the zone-wide Cloudflare Web Analytics beacon from being injected.
    const cache = result.get('cache-control') || 'public, max-age=0';
    if (!/(?:^|,)\s*no-transform\s*(?:,|$)/i.test(cache)) result.set('cache-control', cache + ', no-transform');
    result.delete('nel');
    result.delete('report-to');
    result.delete('reporting-endpoints');
    // Edge analytics may still inject markup even when no-transform is set.
    // Restrict executable script and network connections to our own origin.
    result.set('content-security-policy', "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'; base-uri 'self'");
    if (result.has('link')) result.set('link', result.get('link').replaceAll(ORIGIN, PUBLIC).replaceAll('https://toddletoy.netlify.app', PUBLIC));
    if (upstream.status >= 300 && upstream.status < 400 && result.has('location')) {
      const location = new URL(result.get('location'), target);
      if (![ORIGIN, 'https://toddletoy.netlify.app'].includes(location.origin)) return new Response('Unexpected upstream redirect.', {status: 502});
      result.set('location', PUBLIC + location.pathname + location.search + location.hash);
    }
    return new Response(upstream.body, {status: upstream.status, statusText: upstream.statusText, headers: result});
  }
};
