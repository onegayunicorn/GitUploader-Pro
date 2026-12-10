const assert = require('node:assert/strict');
const createCors = require('./cors.js');
const { getClientIp } = require('./ip.js');
const { resolveHost } = require('./dns.js');

function mockResponse() {
  const headers = new Map();
  return {
    headers,
    statusCode: 200,
    ended: false,
    setHeader(name, value) { headers.set(name.toLowerCase(), String(value)); },
    end() { this.ended = true; },
  };
}

function runMiddleware(middleware, req) {
  const res = mockResponse();
  let nextCalled = false;
  middleware(req, res, () => { nextCalled = true; });
  return { res, nextCalled };
}

async function run() {
  const cors = createCors({ origins: ['https://allowed.example'], credentials: true });
  let result = runMiddleware(cors, { method: 'GET', headers: { origin: 'https://allowed.example' } });
  assert.equal(result.nextCalled, true);
  assert.equal(result.res.headers.get('access-control-allow-origin'), 'https://allowed.example');
  assert.equal(result.res.headers.get('access-control-allow-credentials'), 'true');

  result = runMiddleware(cors, { method: 'OPTIONS', headers: { origin: 'https://allowed.example' } });
  assert.equal(result.res.statusCode, 204);
  assert.equal(result.res.ended, true);
  assert.equal(result.nextCalled, false);

  result = runMiddleware(cors, { method: 'GET', headers: { origin: 'https://blocked.example' } });
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);

  result = runMiddleware(createCors({ origins: ['*'] }), { method: 'GET', headers: { origin: 'https://any.example' } });
  assert.equal(result.res.headers.get('access-control-allow-origin'), '*');
  assert.equal(runMiddleware(createCors({ origins: ['*'], credentials: true }), {
    method: 'GET', headers: { origin: 'https://any.example' },
  }).res.statusCode, 403);

  assert.equal(getClientIp({
    headers: { 'x-forwarded-for': 'invalid, [2001:db8::1], 192.0.2.8' },
    socket: { remoteAddress: '127.0.0.1' },
  }, { trustProxy: true }), '2001:db8::1');
  assert.equal(getClientIp({
    headers: { 'x-forwarded-for': '203.0.113.5' },
    socket: { remoteAddress: '::ffff:192.0.2.44' },
  }), '192.0.2.44');
  assert.equal(getClientIp({ headers: {}, socket: { remoteAddress: 'not-an-ip' } }), null);

  assert.deepEqual(await resolveHost('192.0.2.10'), [{ address: '192.0.2.10', family: 4 }]);
  assert.deepEqual(await resolveHost('2001:db8::1'), [{ address: '2001:db8::1', family: 6 }]);
  const expectedRecords = [{ address: '203.0.113.4', family: 4 }];
  let resolverOptions;
  const records = await resolveHost('example.test', {
    family: 4,
    resolver: async (_host, options) => { resolverOptions = options; return expectedRecords; },
  });
  assert.equal(records, expectedRecords);
  assert.deepEqual(resolverOptions, { all: true, verbatim: true, family: 4 });
  await assert.rejects(resolveHost('   '), { name: 'TypeError', message: 'A hostname is required' });

  console.log('Node utility checks passed: CORS, client IP, and DNS.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
