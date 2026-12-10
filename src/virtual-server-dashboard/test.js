'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { createApp, validateCors } = require('./server');

function call(port, route, options = {}) {
  return new Promise((resolve, reject) => {
    const body = options.body ? JSON.stringify(options.body) : '';
    const req = http.request({
      host: '127.0.0.1', port, path: route, method: options.method || 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}), ...(options.headers || {}) },
    }, (res) => {
      let text = '';
      res.setEncoding('utf8'); res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => { let json = {}; try { json = JSON.parse(text); } catch { /* Keep empty payload for assertion. */ } resolve({ status: res.statusCode, json, text }); });
    });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
}

async function run() {
  const configPath = path.join(os.tmpdir(), `vsd-cors-${process.pid}-${Date.now()}.json`);
  const token = 'test-token-with-at-least-24-characters';
  const server = createApp({ token, configPath }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;
  const auth = { Authorization: `Bearer ${token}` };
  try {
    const health = await call(port, '/api/health');
    assert.strictEqual(health.status, 200); assert.strictEqual(health.json.status, 'online');
    const page = await call(port, '/');
    assert.strictEqual(page.status, 200); assert.ok(page.text.includes('Virtual Server Dashboard'));
    const oscillatorModule = await call(port, '/src/virtual-server-dashboard/oscillator.js');
    assert.strictEqual(oscillatorModule.status, 200); assert.ok(oscillatorModule.text.includes('waveSample'));
    const denied = await call(port, '/api/metrics');
    assert.strictEqual(denied.status, 401);
    const metrics = await call(port, '/api/metrics', { headers: auth });
    assert.strictEqual(metrics.status, 200); assert.strictEqual(metrics.json.healthy, true); assert.ok(metrics.json.memoryPercent >= 0);
    const dns = await call(port, '/api/dns/resolve', { method: 'POST', headers: auth, body: { hostname: 'localhost' } });
    assert.strictEqual(dns.status, 200); assert.ok(Array.isArray(dns.json.addresses)); assert.ok(dns.json.addresses.length > 0);
    const invalidCors = await call(port, '/api/config/cors', { method: 'POST', headers: auth, body: { enabled: true, origins: ['*'], methods: ['GET'], headers: ['Content-Type'], credentials: true } });
    assert.strictEqual(invalidCors.status, 400);
    const savedCors = await call(port, '/api/config/cors', { method: 'POST', headers: auth, body: { enabled: true, origins: ['http://localhost:3000'], methods: ['GET', 'POST'], headers: ['Content-Type'], credentials: false } });
    assert.strictEqual(savedCors.status, 200); assert.strictEqual(savedCors.json.origins[0], 'http://localhost:3000');
    assert.throws(() => validateCors({ origins: ['*'], credentials: true }), /Wildcard origins/);
    console.log('PASS health endpoint and dashboard asset delivery');
    console.log('PASS token-protected metrics');
    console.log('PASS authenticated DNS lookup');
    console.log('PASS CORS validation and persisted update');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try { fs.unlinkSync(configPath); } catch { /* Temporary config may not have been written. */ }
  }
}

run().catch((error) => { console.error('FAIL', error.message); process.exitCode = 1; });
