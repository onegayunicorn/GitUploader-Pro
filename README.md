# GitUploader Pro

> **Developer tools · GitHub repository importer · PWA**
>
> Preview first. Commit with confidence. Keep imported files safely namespaced.

GitUploader Pro is a browser-based GitHub companion for reviewing repository snapshots, committing selected files under `vendor/`, and publishing the hosted app to GitHub Pages.

- **Repository importer:** search repositories you can access, inspect the source default branch, preview its file manifest, select files, and create one commit under `vendor/owner-repo/`.
- **Workflow-safe snapshots:** source paths stay intact, including `.github/workflows/`, but remain nested under `vendor/` so they are data in the destination repository—not active workflows.
- **App publishing:** preview the hosted app files, confirm possible root replacements, commit the app to the configured repository, and request GitHub Pages setup.
- **Pages Studio:** create a separate static page under `sites/name/`, configure its virtual host label and oscillator waveform/frequency/level, preview the generated page, host mapping, and oscillator config, then commit them to a selected repository. The generated tone runs in the visitor’s browser.
- **Task dashboard:** jump directly to the Pages preview, load repository workflows, or publish a reviewed Pages build. Publishing always requires the current preview and confirmation.
- **Developer tools:** inspect files and package scripts through a constrained browser terminal, and browse or dispatch GitHub Actions workflows remotely.
- **Node server utilities:** the dashboard links to a reference page for `src/cors.js`, `src/ip.js`, and `src/dns.js`. These CommonJS helpers use Node built-ins only; run `cd src && npm test` to check CORS, IP parsing, and DNS behavior. They are server-side utilities, not code that GitHub Pages executes.
- **Virtual Server Dashboard:** open `virtual-server-dashboard.html` for local oscillator controls, public GitHub repository lookup, API request testing, and a dashboard for the local Node service. The backend lives in `src/virtual-server-dashboard/`; run `npm install`, copy `.env.example` to `.env`, set a strong `BACKEND_TOKEN`, then run `npm start` from that folder. `npm test` checks authenticated metrics, DNS lookup, and CORS policy behavior. Provider hosting, DNS writes, SSL issuance, file management, databases, and local network scans are clearly marked unavailable until real infrastructure is integrated.
- **Prompt Engine page:** open `prompt-engine.html` as a separate workspace from its dashboard shortcut. Reuse `src/prompt-engine/promptEngine.js` and `src/prompt-engine/pipeline.js` for provider-agnostic generation and guided draft, summary, or action-plan workflows. Paste authorized source text or attach up to five supported text/code files (128 KB each; combined source is limited to 24,000 characters). Files are read locally and included only when you run the pipeline; private URLs are not fetched automatically. The page does not embed vendor API keys; generation needs the Miniapps AI runtime and may require sign-in or credits.
- **Local AI Lab:** open `local-ai.html` as a separate page. It runs a tiny 2×2 dense-layer demo through WebGPU when available, with an on-device CPU fallback, inline sample weights, and responsible-use notes. Inputs never go to a model API; this teaching model is not a general-purpose AI.
- **Virtual Device Lab:** open `virtual-device.html` for a local voltage/current/power and thermal simulator with live telemetry, pause/reset controls, a quick self-check, and reusable modules in `src/virtual-device/`. It is a simplified browser simulation, not hardware qualification or a Node.js service.
- **Reusable Pages modules:** `src/config/virtualHost.js`, `src/lib/oscillator.js`, `src/builder/pagesServerBuilder.js`, and `src/publish/pagesPublish.js` provide safe, browser-compatible configuration, file generation, and GitHub API commits.
- **Installable PWA:** install from a supported browser and cache the app shell for faster/offline startup. GitHub API operations require a network connection.

## Use the hosted app

1. Open the GitHub Pages app and connect with a fine-grained personal access token.
2. Grant only the repository permissions needed for your task: source contents read, destination contents read/write, and Actions read/write when using workflow tools. Pages setup may require Pages write permission.
3. Search and select a source repository.
4. Set the target repository, preview the default branch manifest, review paths and selections, then commit.
5. For app publishing, use the separate publish panel and review its file list before confirming.

The token is held in page memory only; this app does not save it. Disconnect or close the tab to clear the in-page session.

## Browser terminal boundaries

The terminal is a read-only, repository-aware browser sandbox. It supports commands such as `help`, `pwd`, `cd`, `ls`, `cat`, `get`, `npm run`, and `pkg` for inspecting repository contents and scripts. It does **not** execute arbitrary shell commands, install packages, or run local Node.js builds. Use the Actions panel to dispatch a configured GitHub Actions workflow for remote builds and pipelines.

## Node server utilities

The CORS middleware, client IP helper, and DNS resolver are isolated CommonJS modules under `src/`. Run their dependency-free checks in Node with `cd src && npm test`. Trust forwarded proxy headers only when requests come through a proxy you control, and configure explicit CORS origins for credentialed production requests. The browser app and GitHub Pages do not provide an Express server or DNS runtime; use a Node host or suitable GitHub Actions workflow for server execution.

## Pages Studio boundaries

GitHub Pages serves static files; it is not a backend server runtime. Pages Studio writes a reviewable `index.html` and `oscillator-config.json` into the selected repository, then tries to confirm or enable Pages and provides the site URL when available. The virtual host field is metadata only—custom domains still require separate GitHub Pages and DNS configuration. Use a token with target Contents write access and Pages access if automatic setup is needed.

## Project

- GitHub: [onegayunicorn](https://github.com/onegayunicorn)
- Repository: [GitUploader-Pro](https://github.com/onegayunicorn/GitUploader-Pro)
- Web app: [GitHub Pages](https://onegayunicorn.github.io/GitUploader-Pro/)

This PWA is not a native desktop binary. Native filesystem access, OS keychain integration, and local build execution require a separately built and security-reviewed desktop shell.