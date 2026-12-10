# Virtual Server Dashboard backend

Node.js 14+ local backend for the dashboard page in the parent workspace. The server serves the dashboard at `http://127.0.0.1:8787/` and provides authenticated local health metrics, persisted CORS configuration, and DNS lookups.

## Run locally

1. From this directory run `npm install`.
2. Copy `.env.example` to `.env` and set `BACKEND_TOKEN` to a private random value at least 24 characters long.
3. Run `npm start` and open `http://127.0.0.1:8787/`.
4. Enter the same token in the dashboard access-token field, then connect. The token is held in tab memory only.
5. Run `npm test` for the backend HTTP tests.

For Docker, run `docker compose --env-file .env -f docker-compose.yml up --build` from this directory. The container listens on its bridge interface but is published only to host loopback (`127.0.0.1:8787`). The persistent named volume stores only the CORS policy.

The API binds to loopback by default. Do not expose it directly to the public internet. If a trusted TLS reverse proxy is used, set an exact `CORS_ORIGINS` allowlist, protect the host with network controls, and rotate the token. CORS is not authentication.

## Endpoints

- `GET /api/health` — minimal liveness response.
- `GET /api/metrics` — bearer-token protected CPU, memory, uptime, and process counts. Storage and connections are `null` when the OS metric is not implemented.
- `GET /api/config/cors` and `POST /api/config/cors` — bearer-token protected policy read/update. Updates are validated, written with restrictive file permissions, and immediately applied to subsequent requests.
- `POST /api/dns/resolve` — bearer-token protected read-only lookup. It never changes DNS records.

The backend uses the workspace Node helpers at `../cors.js`, `../ip.js`, and `../dns.js`. It rate-limits requests in memory and rejects wildcard origins with credentialed CORS.

## Deliberate limitations

GitHub public repository lookup and local waveform generation run in the browser. This backend does not implement account authentication, a database, file management, package hosting, SSL issuance, Cloudflare DNS writes, network scanning, or deploy actions. Those require separate, authorized infrastructure and are reported as unavailable in the dashboard. Never place provider credentials in frontend code or commit a real `.env` file.
