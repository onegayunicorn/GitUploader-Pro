const dns = require('node:dns').promises;
const net = require('node:net');

/**
 * Resolve a hostname to address records, or return an IP literal without performing DNS.
 *
 * @param {string} hostname Host name or IPv4/IPv6 literal to resolve.
 * @param {object} [options={}] DNS lookup options.
 * @param {Function} [options.resolver] Optional async resolver; defaults to `dns.lookup`.
 * @param {number} [options.family=0] Address family filter passed to the resolver (0, 4, or 6).
 * @returns {Promise<Array<{address: string, family: number}>>} Address records, unchanged from the resolver.
 * @throws {TypeError} If hostname is not a non-empty string.
 * @throws {Error} If the DNS resolver rejects the lookup.
 *
 * @example
 * const { resolveHost } = require('./dns');
 * const express = require('express');
 * const app = express();
 * app.get('/resolve', async (req, res, next) => {
 *   try {
 *     res.json(await resolveHost(req.query.host, { family: 4 }));
 *   } catch (error) { next(error); }
 * });
 */
async function resolveHost(hostname, options = {}) {
  if (typeof hostname !== 'string' || hostname.trim() === '') {
    throw new TypeError('A hostname is required');
  }
  const host = hostname.trim();
  const family = net.isIP(host);
  if (family) return [{ address: host, family }];

  const resolver = options.resolver || dns.lookup;
  if (typeof resolver !== 'function') throw new TypeError('resolver must be a function');
  return await resolver(host, {
    all: true,
    verbatim: true,
    family: options.family || 0,
  });
}

module.exports = { resolveHost };
