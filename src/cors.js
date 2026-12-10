const DEFAULT_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const DEFAULT_HEADERS = ['Content-Type', 'Authorization'];

/**
 * Create a small CORS middleware compatible with Express and Node-style response objects.
 * Requests without an Origin header are passed through without CORS headers. Requests with
 * an unapproved Origin are rejected with 403. A wildcard origin is allowed only without credentials.
 *
 * @param {object} [options={}] Middleware configuration.
 * @param {string[]} [options.origins=[]] Allowed Origin values. Use `'*'` for any origin only when credentials are false.
 * @param {string[]} [options.methods] Allowed HTTP methods; defaults to GET, POST, PUT, PATCH, DELETE, OPTIONS.
 * @param {string[]} [options.headers] Allowed request headers; defaults to Content-Type and Authorization.
 * @param {boolean} [options.credentials=false] Whether to allow credentialed requests.
 * @param {number} [options.maxAge=600] Preflight cache duration in seconds.
 * @returns {(req: object, res: object, next: Function) => void} Middleware function.
 * @throws {TypeError} If the supplied option collections are not arrays.
 *
 * @example
 * const express = require('express');
 * const createCors = require('./cors');
 * const app = express();
 * app.use(createCors({ origins: ['https://example.com'], credentials: true }));
 * app.get('/health', (_req, res) => res.json({ ok: true }));
 */
function createCors(options = {}) {
  const origins = options.origins ?? [];
  const methods = options.methods ?? DEFAULT_METHODS;
  const headers = options.headers ?? DEFAULT_HEADERS;
  if (!Array.isArray(origins) || !Array.isArray(methods) || !Array.isArray(headers)) {
    throw new TypeError('origins, methods, and headers must be arrays');
  }

  const allowedOrigins = new Set(origins.filter((origin) => typeof origin === 'string'));
  const allowedMethods = methods.map(String);
  const allowedHeaders = headers.map(String);
  const credentials = options.credentials === true;
  const maxAge = Number.isFinite(Number(options.maxAge)) ? Number(options.maxAge) : 600;
  const allowsWildcard = allowedOrigins.has('*') && !credentials;

  return function corsMiddleware(req, res, next) {
    res.setHeader('Access-Control-Allow-Methods', allowedMethods.join(', '));
    res.setHeader('Access-Control-Allow-Headers', allowedHeaders.join(', '));
    res.setHeader('Access-Control-Max-Age', String(maxAge));

    const origin = req?.headers?.origin;
    const hasOrigin = typeof origin === 'string' && origin.length > 0;
    const originAllowed = hasOrigin && (allowedOrigins.has(origin) || allowsWildcard);

    if (originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', allowsWildcard ? '*' : origin);
      res.setHeader('Vary', 'Origin');
      if (credentials) res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    if (req?.method === 'OPTIONS') {
      if (!originAllowed) {
        res.statusCode = 403;
        res.end();
        return;
      }
      res.statusCode = 204;
      res.end();
      return;
    }

    if (hasOrigin && !originAllowed) {
      res.statusCode = 403;
      res.end();
      return;
    }

    if (typeof next === 'function') next();
  };
}

module.exports = createCors;
