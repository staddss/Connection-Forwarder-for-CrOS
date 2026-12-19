import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDevServer } from '../scripts/dev-server.mjs';

function httpGet(port, reqPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method: 'GET' }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('dev-server serves IWA assets with required isolation headers and blocks traversal', async () => {
  const server = createDevServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const indexRes = await httpGet(port, '/');
    assert.equal(indexRes.status, 200);
    assert.match(indexRes.headers['content-type'], /text\/html/);
    assert.equal(indexRes.headers['cross-origin-opener-policy'], 'same-origin');
    assert.equal(indexRes.headers['cross-origin-embedder-policy'], 'require-corp');
    assert.equal(indexRes.headers['cross-origin-resource-policy'], 'same-origin');
    assert.match(indexRes.headers['content-security-policy'], /require-trusted-types-for 'script'/);
    assert.match(indexRes.headers['permissions-policy'], /direct-sockets=\(self\)/);

    const manifestRes = await httpGet(port, '/.well-known/manifest.webmanifest');
    assert.equal(manifestRes.status, 200);
    assert.match(manifestRes.headers['content-type'], /application\/manifest\+json/);
    const manifest = JSON.parse(manifestRes.body.toString('utf-8'));
    assert.equal(manifest.name, 'Connection Forwarder for CrOS');
    assert.equal(manifest.version, '1.0.0');
    assert.deepEqual(manifest.permissions_policy['direct-sockets'], ['self']);
    assert.deepEqual(manifest.permissions_policy['local-network'], ['self']);
    assert.deepEqual(manifest.permissions_policy['loopback-network'], ['self']);

    const jsRes = await httpGet(port, '/src/main.js');
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers['content-type'], /text\/javascript/);

    const iconRes = await httpGet(port, '/icons/icon-192.png');
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers['content-type'], 'image/png');
    assert.equal(iconRes.body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true);

    const traversalRes = await httpGet(port, '/../../package.json');
    assert.ok(traversalRes.status === 403 || traversalRes.status === 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
