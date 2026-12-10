const net = require('node:net');

/**
 * Determine a client IP from a trusted X-Forwarded-For chain or the direct socket address.
 * Forwarded values are trusted only when `trustProxy` is explicitly enabled. Candidates are
 * validated with Node's net.isIP; IPv6-mapped IPv4 prefixes and enclosing brackets are removed.
 *
 * @param {object} req Node or Express request with headers/socket/connection fields.
 * @param {object} [options={}] Extraction options.
 * @param {boolean} [options.trustProxy=false] Whether to inspect X-Forwarded-For.
 * @returns {string|null} First valid IP address, or null when no candidate is valid.
 * @throws {TypeError} No error is expected for ordinary request objects; malformed input returns null.
 *
 * @example
 * const express = require('express');
 * const { getClientIp } = require('./ip');
 * const app = express();
 * app.get('/whoami', (req, res) => {
 *   // Enable trustProxy only when requests arrive through a proxy you control.
 *   res.json({ ip: getClientIp(req, { trustProxy: true }) });
 * });
 */
function getClientIp(req, options = {}) {
  const candidates = [];
  if (options.trustProxy === true) {
    const forwardedFor = req?.headers?.['x-forwarded-for'];
    if (typeof forwardedFor === 'string') candidates.push(...forwardedFor.split(','));
  }
  candidates.push(req?.socket?.remoteAddress, req?.connection?.remoteAddress);

  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    let address = candidate.trim();
    if (address.startsWith('[') && address.endsWith(']')) address = address.slice(1, -1);
    address = address.replace(/^::ffff:/i, '');
    if (net.isIP(address)) return address;
  }
  return null;
}

module.exports = { getClientIp };
