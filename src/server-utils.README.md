# Node Server Utilities

Three dependency-free CommonJS modules are provided here:

- `cors.js` exports `createCors(options)` for Express or compatible Node middleware.
- `ip.js` exports `getClientIp(req, { trustProxy })`. Trust forwarded addresses only behind a proxy you control.
- `dns.js` exports async `resolveHost(hostname, options)` with a testable custom resolver.

## Run the checks

From this directory, run `npm test` (or `node test-node-utils.cjs`). The test script uses Node built-ins only and covers CORS allow/deny/preflight behavior, trusted and normalized client addresses, IP literals, and custom DNS resolver options.

## Use the modules

```js
const createCors = require('./cors');
const { getClientIp } = require('./ip');
const { resolveHost } = require('./dns');

app.use(createCors({ origins: ['https://your-site.example'] }));
app.get('/client', (req, res) => res.json({ ip: getClientIp(req) }));
app.get('/resolve', async (req, res, next) => {
  try { res.json(await resolveHost(req.query.host)); }
  catch (error) { next(error); }
});
```

These are server-side Node utilities. GitHub Pages and the Miniapp browser sandbox do not provide an Express server or Node DNS runtime. Use a Node host or a configured GitHub Actions workflow to execute server code.
