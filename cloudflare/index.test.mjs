import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.mjs';
const host = 'https://toddletoy.bitstreambluffs.com';
test('fixed origin, method, privacy and manifest forwarding', async () => {
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.equal(url.origin, 'https://toddletoy.sledhead.ing');
    assert.equal(url.pathname, '//example.net/manifest.json');
    assert.equal(url.search, '');
    assert.equal(opts.headers.get('cookie'), null);
    assert.equal(opts.headers.get('authorization'), null);
    assert.equal(opts.headers.get('referer'), null);
    assert.equal(opts.headers.get('range'), 'bytes=0-10');
    return new Response('{}', {headers: {'content-type':'application/manifest+json', 'set-cookie':'bad=1'}});
  };
  try {
    const r = await worker.fetch(new Request(host+'//example.net/manifest.json?private=1', {headers:{cookie:'private=1', authorization:'Bearer test', referer:'https://example.net', range:'bytes=0-10'}}));
    assert.equal(r.status, 200); assert.equal(r.headers.get('set-cookie'), null); assert.match(r.headers.get('cache-control'), /no-transform/); assert.match(r.headers.get('content-security-policy'), /connect-src 'self'/); assert.equal(r.headers.get('content-type'),'application/manifest+json');
    assert.equal((await worker.fetch(new Request(host,{method:'POST'}))).status,405);
  } finally {globalThis.fetch = saved;}
});
test('redirects stay on the new hostname and external redirects are rejected', async () => {
  const saved = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.redirect('https://toddletoy.sledhead.ing/atoms',302);
    assert.equal((await worker.fetch(new Request(host))).headers.get('location'),host+'/atoms');
    globalThis.fetch = async () => Response.redirect('https://example.net/',302);
    assert.equal((await worker.fetch(new Request(host))).status,502);
  } finally {globalThis.fetch=saved;}
});

test('insecure navigation redirects to HTTPS', async () => {
  const r = await worker.fetch(new Request('http://toddletoy.bitstreambluffs.com/atoms?x=1'));
  assert.equal(r.status,308); assert.equal(r.headers.get('location'),host+'/atoms?x=1');
});

test('Cloudflare visitor protocol preserves HTTPS enforcement behind edge normalization', async () => {
  const r = await worker.fetch(new Request(host+'/atoms', {headers:{'cf-visitor':'{"scheme":"http"}'}}));
  assert.equal(r.status,308); assert.equal(r.headers.get('location'),host+'/atoms');
});
