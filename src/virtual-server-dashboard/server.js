'use strict';

require('dotenv').config();
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const createCors = require('../cors');
const { resolveHost } = require('../dns');
const { getClientIp } = require('../ip');

const VERSION = '1.0.0';
const DEFAULT_CORS = {
  enabled: true,
  origins: (process.env.CORS_ORIGINS || 'http://127.0.0.1:8787,http://localhost:8787,http://localhost:3000,http://localhost:4173').split(',').map((v) => v.trim()).filter(Boolean),
  methods: ['GET', 'POST', 'OPTIONS'],
  headers: ['Content-Type', 'Authorization'],
  credentials: false,
  maxAge: 600,
};

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function validateCors(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('A CORS settings object is required.');
  const origins = Array.isArray(value.origins) ? value.origins : [];
  const methods = Array.isArray(value.methods) ? value.methods : DEFAULT_CORS.methods;
  const headers = Array.isArray(value.headers) ? value.headers : DEFAULT_CORS.headers;
  const credentials = value.credentials === true;
  if (origins.some((origin) => typeof origin !== 'string' || (origin !== '*' && !/^https?:\/\//i.test(origin)))) throw new TypeError('Origins must be HTTP(S) origins or a wildcard.');
  if (origins.includes('*') && credentials) throw new TypeError('Wildcard origins cannot be combined with credentials.');
  const allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
  if (!methods.length || methods.some((method) => !allowedMethods.includes(String(method).toUpperCase()))) throw new TypeError('Unsupported CORS method.');
  if (headers.some((header) => typeof header !== 'string' || !/^[a-z0-9-]+$/i.test(header))) throw new TypeError('Invalid CORS header name.');
  return { enabled: value.enabled !== false, origins, methods: methods.map((method) => String(method).toUpperCase()), headers, credentials, maxAge: 600 };
}

function readCorsFile(file) {
  try { return validateCors(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch (error) { if (error.code === 'ENOENT') return validateCors(DEFAULT_CORS); throw error; }
}

function createApp({ token = process.env.BACKEND_TOKEN, configPath = path.join(__dirname, 'data', 'cors.json') } = {}) {
  if (!token || String(token).length < 24) throw new Error('Set BACKEND_TOKEN to a random value of at least 24 characters.');
  const app = express();
  app.disable('x-powered-by');
  let corsConfig = readCorsFile(configPath);
  let previousCpu = null;
  const rate = new Map();

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (corsConfig.enabled) return createCors(corsConfig)(req, res, next);
    if (req.method === 'OPTIONS') return res.status(403).end();
    next();
  });
  const dashboardRoot = path.resolve(__dirname, '../..');
  app.get('/', (req, res) => res.sendFile(path.join(dashboardRoot, 'virtual-server-dashboard.html')));
  app.get('/virtual-server-dashboard.css', (req, res) => res.sendFile(path.join(dashboardRoot, 'virtual-server-dashboard.css')));
  app.get('/virtual-server-dashboard.js', (req, res) => res.sendFile(path.join(dashboardRoot, 'virtual-server-dashboard.js')));
  app.get('/src/virtual-server-dashboard/oscillator.js', (req, res) => res.sendFile(path.join(dashboardRoot, 'src', 'virtual-server-dashboard', 'oscillator.js')));
  app.get('/hosted-localization.js', (req, res) => res.sendFile(path.join(dashboardRoot, 'hosted-localization.js')));
  app.get('/locales/en.json', (req, res) => res.sendFile(path.join(dashboardRoot, 'locales', 'en.json')));
  app.get('/src/i18n/pagesBuilder.json', (req, res) => res.sendFile(path.join(dashboardRoot, 'src', 'i18n', 'pagesBuilder.json')));
  app.use(express.json({ limit: '32kb', strict: true }));
  app.use((req, res, next) => {
    const now = Date.now();
    const ip = getClientIp(req) || 'unknown';
    const record = rate.get(ip) || { start: now, count: 0 };
    if (now - record.start > 60000) { record.start = now; record.count = 0; }
    record.count += 1; rate.set(ip, record);
    if (rate.size > 4000) for (const [key, item] of rate) if (now - item.start > 60000) rate.delete(key);
    if (record.count > 120) return res.status(429).json({ error: 'Rate limit reached. Try again shortly.' });
    next();
  });
  const requireAuth = (req, res, next) => {
    const supplied = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!safeEqual(supplied, token)) return res.status(401).json({ error: 'A valid backend access token is required.' });
    next();
  };

  app.get('/api/health', (req, res) => res.json({ status: 'online', version: VERSION, uptimeSeconds: Math.floor(process.uptime()) }));
  app.get('/api/metrics', requireAuth, (req, res) => {
    const cpus = os.cpus();
    const totals = cpus.reduce((sum, cpu) => {
      const times = cpu.times;
      sum.total += Object.values(times).reduce((a, b) => a + b, 0);
      sum.idle += times.idle;
      return sum;
    }, { total: 0, idle: 0 });
    let cpuPercent = 0;
    if (previousCpu && totals.total > previousCpu.total) cpuPercent = Math.round(100 * (1 - (totals.idle - previousCpu.idle) / (totals.total - previousCpu.total)));
    previousCpu = totals;
    const memoryPercent = Math.round((1 - os.freemem() / os.totalmem()) * 100);
    res.json({ healthy: true, cpuPercent: Math.max(0, Math.min(100, cpuPercent)), memoryPercent, storagePercent: null, uptimeSeconds: Math.floor(process.uptime()), activeServices: 1, totalServices: 1, activeConnections: null, hostname: os.hostname(), platform: process.platform });
  });
  app.get('/api/config/cors', requireAuth, (req, res) => res.json(corsConfig));
  app.post('/api/config/cors', requireAuth, (req, res) => {
    try {
      const nextConfig = validateCors(req.body);
      fs.mkdirSync(path.dirname(configPath), { recursive: true });
      const temporary = `${configPath}.${process.pid}.tmp`;
      fs.writeFileSync(temporary, `${JSON.stringify(nextConfig, null, 2)}\n`, { mode: 0o600 });
      fs.renameSync(temporary, configPath);
      corsConfig = nextConfig;
      res.json(corsConfig);
    } catch (error) { res.status(400).json({ error: error.message || 'Invalid CORS settings.' }); }
  });
  app.post('/api/dns/resolve', requireAuth, async (req, res) => {
    const hostname = req.body && req.body.hostname;
    if (typeof hostname !== 'string' || !hostname.trim() || hostname.length > 253) return res.status(400).json({ error: 'A valid hostname is required.' });
    try { res.json({ hostname: hostname.trim(), addresses: await resolveHost(hostname.trim()) }); }
    catch (error) { res.status(502).json({ error: 'DNS lookup failed.' }); }
  });
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof SyntaxError && error.status === 400) return res.status(400).json({ error: 'Request body must contain valid JSON.' });
    return res.status(500).json({ error: 'Unexpected backend error.' });
  });
  return app;
}

if (require.main === module) {
  try {
    const app = createApp();
    const port = Number(process.env.PORT) || 8787;
    const host = process.env.HOST || '127.0.0.1';
    app.listen(port, host, () => console.log(`Virtual Server Dashboard API listening at http://${host}:${port}`));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { createApp, validateCors };
