import { initializeHostedTranslations } from './hosted-localization.js';
import { waveSample } from './src/virtual-server-dashboard/oscillator.js';

const $ = (id) => document.getElementById(id);
let translate = null;
const t = (key, values) => window.miniappI18n?.t(key, values) ?? translate?.(key, values) ?? key;
const state = { api: 'http://localhost:8787', token: '', connected: false, history: [], signalOn: false, phase: 0, frame: 0, poll: 0, fileText: '', objectUrl: '' };
const demoDevices = [
  { name: 'This server', ip: '192.168.1.12', type: 'Server', online: true },
  { name: 'Laptop', ip: '192.168.1.8', type: 'Computer', online: true },
  { name: 'Phone', ip: '192.168.1.15', type: 'Mobile', online: true },
  { name: 'Smart device', ip: '192.168.1.20', type: 'IoT', online: false },
];
const apiHeaders = () => state.token ? { Authorization: `Bearer ${state.token}` } : {};

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.hidden = true; }, 3600);
}
function setResult(element, message, kind = '') {
  element.textContent = message;
  element.classList.remove('error', 'success');
  if (kind) element.classList.add(kind);
}
async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(`${state.api}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { ...apiHeaders(), ...(options.headers || {}) },
    });
    let payload = {};
    try { payload = await response.json(); } catch { payload = {}; }
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    return payload;
  } finally { clearTimeout(timer); }
}
function drawWave() {
  const canvas = $('waveCanvas');
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const w = rect.width, h = rect.height, mid = h / 2;
  const styles = getComputedStyle(document.documentElement);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = styles.getPropertyValue('--border').trim();
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
  const amplitude = Number($('amplitudeInput').value) / 100 * (h * .41);
  const frequency = Math.max(.1, Math.min(50, Number($('frequencyInput').value) || 1));
  const type = $('waveformSelect').value;
  const harmonics = Math.max(1, Math.min(8, Number($('harmonicsInput').value) || 3));
  ctx.beginPath();
  for (let x = 0; x <= w; x += 1) {
    const angle = (x / w * frequency * Math.PI * 2) + state.phase;
    const sample = waveSample(type, angle, harmonics);
    const y = mid - sample * amplitude;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = styles.getPropertyValue('--lime').trim();
  ctx.lineWidth = 2.5; ctx.shadowColor = styles.getPropertyValue('--lime').trim(); ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
}
function drawMetrics() {
  const canvas = $('metricsCanvas'), rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
  const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const w = rect.width, h = rect.height, styles = getComputedStyle(document.documentElement);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = styles.getPropertyValue('--border').trim(); ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) { const y = i * h / 3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  const lines = [ ['cpu', styles.getPropertyValue('--lime').trim()], ['memory', '#49c9a1'] ];
  for (const [key, color] of lines) {
    ctx.beginPath();
    state.history.forEach((entry, index) => {
      const x = state.history.length < 2 ? w : index / (state.history.length - 1) * w;
      const y = h - Math.max(0, Math.min(100, entry[key] || 0)) / 100 * h;
      if (!index) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  }
}
function renderMetricValues(metrics) {
  const cpu = Math.round(metrics.cpuPercent ?? metrics.cpu ?? 0);
  const memory = Math.round(metrics.memoryPercent ?? metrics.memory ?? 0);
  $('cpuValue').textContent = `${cpu}%`; $('memoryValue').textContent = `${memory}%`;
  $('storageValue').textContent = metrics.storagePercent == null ? '—' : `${Math.round(metrics.storagePercent)}%`;
  $('uptimeValue').textContent = formatUptime(metrics.uptimeSeconds || 0);
  $('serviceValue').textContent = `${metrics.activeServices ?? 1} / ${metrics.totalServices ?? 1}`;
  $('healthValue').textContent = metrics.healthy === false ? 'WARN' : 'ONLINE';
  $('healthHint').textContent = metrics.healthy === false ? t('vsd.healthWarning') : t('vsd.healthLive');
  $('metricsMode').textContent = t('vsd.liveBadge'); $('monitorNotice').textContent = t('vsd.metricsLiveNote');
  state.history.push({ cpu, memory }); if (state.history.length > 50) state.history.shift(); drawMetrics();
}
function formatUptime(seconds) {
  const value = Math.max(0, Math.floor(seconds));
  const days = Math.floor(value / 86400), hours = Math.floor(value % 86400 / 3600), minutes = Math.floor(value % 3600 / 60);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}
function setConnected(online) {
  state.connected = online;
  $('connectionBadge').classList.toggle('offline', !online);
  $('connectionText').textContent = online ? t('vsd.online') : t('vsd.offline');
  $('backendPulse').classList.toggle('online', online);
  $('backendState').textContent = online ? t('vsd.connected') : t('vsd.demoMode');
  $('corsStatus').textContent = online ? t('vsd.corsBackendReady') : t('vsd.backendRequired');
  $('latencyValue').textContent = online ? $('latencyValue').textContent : '—';
}
async function checkBackend() {
  const raw = $('apiOriginInput').value.trim().replace(/\/$/, '');
  if (!/^https?:\/\//i.test(raw)) { showToast(t('vsd.invalidApiUrl')); return; }
  state.api = raw;
  state.token = $('backendTokenInput').value;
  const start = performance.now();
  try {
    const health = await request('/api/health');
    const metrics = await request('/api/metrics');
    setConnected(true);
    $('latencyValue').textContent = `${Math.round(performance.now() - start)} ms`;
    $('backendState').textContent = `${t('vsd.connected')} · ${health.version || 'API'}`;
    $('healthValue').textContent = 'ONLINE';
    renderMetricValues(metrics);
    showToast(t('vsd.backendConnected'));
    if (!state.poll) state.poll = setInterval(pollMetrics, 5000);
    try { await window.miniappsAI?.storage?.setItem('vsdApi', state.api); } catch { /* Keep usable for this tab if storage is unavailable. */ }
  } catch (error) {
    setConnected(false);
    $('healthValue').textContent = t('vsd.demoBadge');
    $('healthHint').textContent = t('vsd.healthDemo');
    $('metricsMode').textContent = t('vsd.demoBadge'); $('monitorNotice').textContent = t('vsd.metricsNote');
    $('latencyValue').textContent = '—';
    showToast(error.name === 'AbortError' ? t('vsd.requestTimeout') : t('vsd.backendFailed', { error: error.message }));
  }
}
async function pollMetrics() {
  if (!state.connected) return;
  try {
    const started = performance.now();
    renderMetricValues(await request('/api/metrics'));
    $('latencyValue').textContent = `${Math.round(performance.now() - started)} ms`;
  } catch { setConnected(false); showToast(t('vsd.backendLost')); }
}
function animate() {
  if (!state.signalOn) return;
  state.phase += .035;
  drawWave();
  state.frame = requestAnimationFrame(animate);
}
function startSignal() { state.signalOn = true; $('signalState').textContent = t('vsd.running'); $('signalState').classList.add('running'); cancelAnimationFrame(state.frame); animate(); }
function stopSignal() { state.signalOn = false; $('signalState').textContent = t('vsd.stopped'); $('signalState').classList.remove('running'); cancelAnimationFrame(state.frame); drawWave(); }
function renderDevices() {
  const list = $('deviceList'), query = $('deviceSearchInput').value.trim().toLowerCase();
  list.replaceChildren();
  const matches = demoDevices.filter((device) => `${device.name} ${device.ip} ${device.type}`.toLowerCase().includes(query));
  if (!matches.length) { const empty = document.createElement('li'); empty.className = 'notice'; empty.textContent = t('vsd.noDevices'); list.append(empty); return; }
  for (const device of matches) {
    const row = document.createElement('li'); row.className = 'device-row';
    const details = document.createElement('span'); details.textContent = device.name;
    const meta = document.createElement('small'); meta.textContent = `${device.ip} · ${device.type}`; details.append(meta);
    const status = document.createElement('b'); status.className = 'device-online'; status.textContent = device.online ? t('vsd.sampleOnline') : t('vsd.sampleOffline');
    row.append(details, status); list.append(row);
  }
}
function parseGithubUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error(t('vsd.invalidGithubUrl')); }
  if (parsed.hostname === 'github.com') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 2) throw new Error(t('vsd.invalidGithubUrl'));
    return { owner: parts[0], repo: parts[1].replace(/\.git$/, '') };
  }
  if (parsed.hostname.endsWith('.github.io')) {
    const owner = parsed.hostname.slice(0, -'.github.io'.length);
    const repo = parsed.pathname.split('/').filter(Boolean)[0] || `${owner}.github.io`;
    return { owner, repo };
  }
  throw new Error(t('vsd.invalidGithubUrl'));
}
async function loadGithub() {
  const output = $('githubResult'); setResult(output, t('vsd.loadingGithub'));
  try {
    const { owner, repo } = parseGithubUrl($('githubUrlInput').value.trim());
    const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) throw new Error(response.status === 404 ? t('vsd.repoNotFound') : t('vsd.githubHttp', { code: response.status }));
    const data = await response.json();
    const branch = $('githubBranchInput').value.trim() || data.default_branch;
    const result = { name: data.full_name, description: data.description || t('vsd.noDescription'), branch, defaultBranch: data.default_branch, stars: data.stargazers_count, pages: data.has_pages ? `https://${owner}.github.io/${repo}/` : null, url: data.html_url };
    output.textContent = `${result.name}\n${result.description}\n${t('vsd.defaultBranch')}: ${result.defaultBranch} · ${t('vsd.selectedBranch')}: ${result.branch} · ★ ${result.stars}${result.pages ? `\n${t('vsd.pagesAvailable')}: ${result.pages}` : `\n${t('vsd.pagesNotEnabled')}`}`;
    output.classList.remove('error'); output.classList.add('success');
  } catch (error) { setResult(output, error.message, 'error'); }
}
async function saveCors() {
  const origins = $('corsOriginsInput').value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
  const methods = $('corsMethodsInput').value.split(',').map((item) => item.trim().toUpperCase()).filter(Boolean);
  const headers = $('corsHeadersInput').value.split(',').map((item) => item.trim()).filter(Boolean);
  const credentials = $('corsCredentialsInput').checked;
  if (origins.some((origin) => origin !== '*' && !/^https?:\/\//i.test(origin))) { setResult($('corsResult'), t('vsd.invalidOrigin'), 'error'); return; }
  if (origins.includes('*') && credentials) { setResult($('corsResult'), t('vsd.wildcardCredentials'), 'error'); return; }
  if (!state.connected) { setResult($('corsResult'), t('vsd.corsDemo'), 'error'); return; }
  try {
    const config = await request('/api/config/cors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: $('corsEnabledInput').checked, origins, methods, headers, credentials }) });
    setResult($('corsResult'), `${t('vsd.corsSaved')} ${JSON.stringify(config)}`, 'success');
  } catch (error) { setResult($('corsResult'), t('vsd.corsSaveFailed', { error: error.message }), 'error'); }
}
async function resolveDns() {
  const host = $('dnsHostInput').value.trim();
  if (!host) { setResult($('dnsResult'), t('vsd.hostnameRequired'), 'error'); return; }
  if (!state.connected) { setResult($('dnsResult'), t('vsd.dnsNeedsBackend'), 'error'); return; }
  setResult($('dnsResult'), t('vsd.resolving'));
  try { const result = await request('/api/dns/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostname: host }) }); setResult($('dnsResult'), JSON.stringify(result.addresses, null, 2), 'success'); }
  catch (error) { setResult($('dnsResult'), t('vsd.dnsFailed', { error: error.message }), 'error'); }
}
async function sendApi(event) {
  event.preventDefault();
  const output = $('apiResult'), url = $('apiUrlInput').value.trim(), method = $('apiMethodSelect').value;
  let parsed;
  try { parsed = new URL(url); if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error(); }
  catch { setResult(output, t('vsd.invalidRequestUrl'), 'error'); return; }
  const options = { method, headers: {} };
  if (['POST', 'PUT', 'PATCH'].includes(method) && $('apiBodyInput').value.trim()) {
    try { options.body = JSON.stringify(JSON.parse($('apiBodyInput').value)); options.headers['Content-Type'] = 'application/json'; }
    catch { setResult(output, t('vsd.invalidJson'), 'error'); return; }
  }
  setResult(output, t('vsd.sending'));
  try {
    const started = performance.now(), response = await fetch(parsed.href, options), text = await response.text();
    let body = text; try { body = JSON.stringify(JSON.parse(text), null, 2); } catch { /* Preserve non-JSON response as text. */ }
    setResult(output, `${t('vsd.responseStatus', { status: response.status, ms: Math.round(performance.now() - started) })}\n\n${body.slice(0, 12000)}`, response.ok ? 'success' : 'error');
  } catch (error) { setResult(output, t('vsd.apiFailed', { error: error.message }), 'error'); }
}
async function previewHtml() {
  const file = $('htmlFileInput').files?.[0];
  if (!file) { showToast(t('vsd.chooseFileFirst')); return; }
  if (file.size > 1024 * 1024) { showToast(t('vsd.fileTooLarge')); return; }
  try {
    state.fileText = await file.text();
    $('htmlPreviewFrame').srcdoc = state.fileText;
    $('htmlPreviewFrame').hidden = false;
    setResult($('hostingResult'), t('vsd.previewReady', { name: file.name, size: Math.ceil(file.size / 1024) }), 'success');
  } catch { setResult($('hostingResult'), t('vsd.fileReadFailed'), 'error'); }
}
function wireInfoButton(id, key) { $(id).addEventListener('click', () => showToast(t(key))); }
async function init() {
  try { translate = await initializeHostedTranslations(); } catch { /* The HTML includes readable English fallback text. */ }
  try {
    const saved = await window.miniappsAI?.storage?.getItem('vsdApi');
    if (saved && /^https?:\/\//.test(saved)) { state.api = saved; $('apiOriginInput').value = saved; }
  } catch { /* Optional remembered URL only; app remains usable without storage. */ }
  state.history = Array.from({ length: 24 }, (_, i) => ({ cpu: 18 + Math.sin(i * .65) * 8, memory: 46 + Math.cos(i * .36) * 9 }));
  renderDevices(); drawMetrics(); drawWave();
  $('connectBackendButton').addEventListener('click', checkBackend);
  $('refreshButton').addEventListener('click', () => { if (state.connected) pollMetrics(); else checkBackend(); });
  $('startSignalButton').addEventListener('click', startSignal); $('stopSignalButton').addEventListener('click', stopSignal);
  $('resetSignalButton').addEventListener('click', () => { stopSignal(); $('waveformSelect').value = 'sine'; $('frequencyInput').value = '2'; $('amplitudeInput').value = '70'; $('harmonicsInput').value = '3'; $('amplitudeValue').textContent = '70%'; $('customControl').hidden = true; state.phase = 0; drawWave(); });
  $('waveformSelect').addEventListener('change', () => { $('customControl').hidden = $('waveformSelect').value !== 'custom'; drawWave(); });
  ['frequencyInput', 'amplitudeInput', 'harmonicsInput'].forEach((id) => $(id).addEventListener('input', () => { if (id === 'amplitudeInput') $('amplitudeValue').textContent = `${$('amplitudeInput').value}%`; drawWave(); }));
  $('loadGithubButton').addEventListener('click', loadGithub); $('saveCorsButton').addEventListener('click', saveCors); $('resolveDnsButton').addEventListener('click', resolveDns);
  $('deviceSearchInput').addEventListener('input', renderDevices); $('refreshDevicesButton').addEventListener('click', () => { renderDevices(); showToast(t('vsd.deviceDemoRefreshed')); });
  $('apiForm').addEventListener('submit', sendApi); $('previewHtmlButton').addEventListener('click', previewHtml);
  $('deployStaticButton').addEventListener('click', () => showToast(t('vsd.providerNeeded')));
  wireInfoButton('serviceInfoButton', 'vsd.dynamicSetup'); wireInfoButton('databaseInfoButton', 'vsd.databaseSetup'); wireInfoButton('sslInfoButton', 'vsd.sslSetup');
  window.addEventListener('resize', () => { drawWave(); drawMetrics(); });
  setInterval(() => { if (!state.connected) { const cpu = 15 + Math.random() * 18, memory = 42 + Math.random() * 12; state.history.push({ cpu, memory }); if (state.history.length > 50) state.history.shift(); drawMetrics(); } }, 1800);
}
init().catch(() => showToast(t('vsd.startupError')));
