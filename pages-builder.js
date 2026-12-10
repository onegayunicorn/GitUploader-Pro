import { buildPagesServer } from './src/builder/pagesServerBuilder.js';
import { publishToGitHubPages } from './src/publish/pagesPublish.js';
import { Oscillator } from './src/lib/oscillator.js';

export function initializePagesBuilder({ api, t, setBusy }) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    title: $('siteTitleInput'), slug: $('siteSlugInput'), repo: $('siteRepoInput'), branch: $('siteBranchInput'),
    host: $('siteHostInput'), waveform: $('siteWaveformSelect'), frequency: $('siteFrequencyInput'), gain: $('siteGainInput'),
    frequencyValue: $('siteFrequencyValue'), gainValue: $('siteGainValue'), play: $('oscillatorPlayButton'), stop: $('oscillatorStopButton'),
    preview: $('pagesPreviewButton'), publish: $('pagesPublishButton'), confirmRow: $('pagesConfirmRow'), confirm: $('pagesConfirm'),
    status: $('pagesBuilderStatus'), fileList: $('pagesBuilderFiles'), previewFrame: $('pagesSitePreview'),
    launch: $('pagesSiteLaunch'),
  };
  let staged = null;
  let audioContext = null;
  let oscillator = null;
  let gainNode = null;

  function status(message, kind = '') {
    ui.status.textContent = message;
    ui.status.className = `tool-status ${kind}`;
    ui.status.hidden = !message;
  }

  function slugify(value) {
    return String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  }

  function getSettings() {
    const title = ui.title.value.trim();
    const slug = slugify(ui.slug.value);
    const repoText = ui.repo.value.trim();
    const repoParts = repoText.split('/');
    if (!title) throw new Error(t('pagesStudio.titleRequired'));
    if (!slug) throw new Error(t('pagesStudio.slugRequired'));
    if (repoParts.length !== 2 || repoParts.some((part) => !/^[A-Za-z0-9_.-]+$/.test(part))) throw new Error(t('pagesStudio.repoFormat'));
    const branch = ui.branch.value.trim();
    if (branch && (branch.startsWith('-') || branch.includes('..') || branch.endsWith('/') || branch.includes(' '))) throw new Error(t('pagesStudio.branchFormat'));
    const frequency = Number(ui.frequency.value);
    const gain = Number(ui.gain.value);
    if (!Number.isFinite(frequency) || frequency < 40 || frequency > 1600 || !Number.isFinite(gain) || gain < 0.01 || gain > 0.5) throw new Error(t('pagesStudio.settingsInvalid'));
    return {
      title, slug, owner: repoParts[0], repo: repoParts[1], branch,
      host: ui.host.value.trim() || `${slug}.pages.local`,
      waveform: ['sine', 'triangle', 'square', 'sawtooth'].includes(ui.waveform.value) ? ui.waveform.value : 'sine',
      frequency, gain,
    };
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  }

  function safeJson(value) {
    return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  }

  function buildPage(settings) {
    const oscillatorSettings = new Oscillator({ frequency: settings.frequency, amplitude: settings.gain, waveform: settings.waveform }).toJSON();
    const config = {
      siteTitle: settings.title,
      virtualHost: settings.host,
      waveform: oscillatorSettings.waveform,
      frequencyHz: oscillatorSettings.frequency,
      gain: oscillatorSettings.amplitude,
      eyebrow: t('pagesStudio.generatedEyebrow'),
      waveformLabel: t('pagesStudio.waveformLabel'),
      frequencyLabel: t('pagesStudio.frequencyLabel'),
      levelLabel: t('pagesStudio.gainLabel'),
      startLabel: t('pagesStudio.generatedStart'),
      stopLabel: t('pagesStudio.generatedStop'),
      hint: t('pagesStudio.generatedHint'),
      audioError: t('pagesStudio.generatedAudioError'),
    };
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#173f32"><meta name="description" content="A small browser oscillator demo hosted with GitHub Pages.">
<title>${escapeHtml(settings.title)}</title>
<style>
:root{color-scheme:dark;--bg:#10251f;--panel:#19372d;--line:#315346;--ink:#f0f4ed;--muted:#b4c6b8;--accent:#c6f06d}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 20% 5%,#244c3c 0,transparent 45%),var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}.card{width:min(100%,620px);padding:clamp(24px,6vw,44px);border:1px solid var(--line);border-radius:24px;background:rgba(25,55,45,.94);box-shadow:0 24px 80px #0004}.eyebrow{margin:0 0 10px;color:var(--accent);font-size:12px;font-weight:800;letter-spacing:.15em;text-transform:uppercase}h1{margin:0;font-size:clamp(32px,8vw,54px);line-height:1.02;letter-spacing:-.05em;overflow-wrap:anywhere}.host{margin:14px 0 28px;color:var(--muted);font-family:ui-monospace,monospace;font-size:13px}.meter{display:flex;justify-content:space-between;gap:12px;padding:13px 0;border-top:1px solid var(--line);color:var(--muted)}.meter strong{color:var(--ink);font-family:ui-monospace,monospace}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:25px}button{min-height:48px;padding:0 20px;border:0;border-radius:12px;background:var(--accent);color:#14251a;font:700 15px system-ui,sans-serif;cursor:pointer}button.secondary{border:1px solid var(--line);background:transparent;color:var(--ink)}button:focus-visible{outline:3px solid white;outline-offset:3px}.hint{margin:19px 0 0;color:var(--muted);font-size:12px}
</style>
</head>
<body><main class="card"><p class="eyebrow" id="eyebrow"></p><h1 id="title"></h1><p class="host" id="host"></p><div class="meter"><span id="waveLabel"></span><strong id="wave"></strong></div><div class="meter"><span id="frequencyLabel"></span><strong id="frequency"></strong></div><div class="meter"><span id="gainLabel"></span><strong id="gain"></strong></div><div class="actions"><button id="play" type="button"></button><button class="secondary" id="stop" type="button"></button></div><p class="hint" id="hint"></p></main>
<script>
const config=${safeJson(config)};document.getElementById('eyebrow').textContent=config.eyebrow;document.getElementById('title').textContent=config.siteTitle;document.getElementById('host').textContent=config.virtualHost;document.getElementById('waveLabel').textContent=config.waveformLabel;document.getElementById('frequencyLabel').textContent=config.frequencyLabel;document.getElementById('gainLabel').textContent=config.levelLabel;document.getElementById('wave').textContent=config.waveform;document.getElementById('frequency').textContent=config.frequencyHz+' Hz';document.getElementById('gain').textContent=Math.round(config.gain*100)+'%';document.getElementById('play').textContent=config.startLabel;document.getElementById('stop').textContent=config.stopLabel;document.getElementById('hint').textContent=config.hint;let context=null,osc=null,volume=null;document.getElementById('play').addEventListener('click',async()=>{try{if(osc)return;context=context||new(window.AudioContext||window.webkitAudioContext)();if(context.state==='suspended')await context.resume();osc=context.createOscillator();volume=context.createGain();osc.type=config.waveform;osc.frequency.value=config.frequencyHz;volume.gain.value=config.gain;osc.connect(volume);volume.connect(context.destination);osc.start()}catch(error){document.querySelector('.hint').textContent=config.audioError}});document.getElementById('stop').addEventListener('click',()=>{if(osc){osc.stop();osc.disconnect();osc=null}if(volume){volume.disconnect();volume=null}});
</script></body></html>`;
  }

  function renderPreview(settings) {
    const path = `sites/${settings.slug}`;
    const page = buildPage(settings);
    staged = {
      settings,
      files: buildPagesServer({ settings, pageHtml: page }),
    };
    ui.fileList.replaceChildren();
    staged.files.forEach((file) => {
      const row = document.createElement('div');
      row.className = 'pages-file-row';
      const pathText = document.createElement('code');
      pathText.textContent = file.path;
      const size = document.createElement('span');
      size.textContent = `${new TextEncoder().encode(file.content).length.toLocaleString()} B`;
      row.append(pathText, size);
      ui.fileList.append(row);
    });
    ui.fileList.hidden = false;
    ui.previewFrame.srcdoc = page;
    ui.previewFrame.hidden = false;
    ui.confirmRow.hidden = false;
    ui.confirm.checked = false;
    ui.publish.disabled = true;
    ui.launch.hidden = true;
    status(t('pagesStudio.previewReady', { path }), 'success');
  }

  async function startPreviewTone() {
    try {
      if (oscillator) return;
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') await audioContext.resume();
      oscillator = audioContext.createOscillator();
      gainNode = audioContext.createGain();
      oscillator.type = ui.waveform.value;
      oscillator.frequency.value = Number(ui.frequency.value);
      gainNode.gain.value = Number(ui.gain.value);
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      oscillator.start();
      ui.play.disabled = true;
      ui.stop.disabled = false;
      status(t('pagesStudio.tonePlaying'), 'success');
    } catch {
      status(t('pagesStudio.audioUnavailable'), 'error');
    }
  }

  function stopPreviewTone() {
    if (oscillator) {
      try { oscillator.stop(); oscillator.disconnect(); } catch { /* Already stopped. */ }
      oscillator = null;
    }
    if (gainNode) { gainNode.disconnect(); gainNode = null; }
    ui.play.disabled = false;
    ui.stop.disabled = true;
  }

  function updateControls() {
    ui.frequencyValue.textContent = `${ui.frequency.value} Hz`;
    ui.gainValue.textContent = `${Math.round(Number(ui.gain.value) * 100)}%`;
    if (oscillator && audioContext && gainNode) {
      oscillator.frequency.setTargetAtTime(Number(ui.frequency.value), audioContext.currentTime, 0.02);
      oscillator.type = ui.waveform.value;
      gainNode.gain.setTargetAtTime(Number(ui.gain.value), audioContext.currentTime, 0.02);
    }
  }

  function invalidateStagedPreview() {
    if (!staged) return;
    staged = null;
    ui.confirmRow.hidden = true;
    ui.confirm.checked = false;
    ui.publish.disabled = true;
    ui.previewFrame.hidden = true;
    ui.fileList.hidden = true;
    status(t('pagesStudio.previewStale'), '');
  }

  async function publish() {
    if (!staged || !ui.confirm.checked) return;
    if (!window.navigator.onLine) { status(t('pagesStudio.onlineRequired'), 'error'); return; }
    const settings = staged.settings;
    const files = staged.files;
    setBusy(ui.publish, true, 'pagesStudio.publishing');
    ui.preview.disabled = true;
    ui.launch.hidden = true;
    status(t('pagesStudio.checking'), '');
    try {
      const published = await publishToGitHubPages({
        api,
        repository: `${settings.owner}/${settings.repo}`,
        branch: settings.branch,
        files,
        message: `Publish Pages oscillator: ${settings.title}`,
      });
      const { owner, repo, branch: branchName } = published;
      status(t('pagesStudio.commitCreated'), '');
      let pages = null;
      try {
        pages = await api(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`);
      } catch {
        try {
          pages = await api(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`, {
            method: 'PUT',
            body: JSON.stringify({ source: { branch: branchName, path: '/' } }),
          });
        } catch { pages = null; }
      }
      if (pages) {
        const base = pages.html_url || (settings.repo.toLowerCase() === `${settings.owner.toLowerCase()}.github.io`
          ? `https://${settings.owner}.github.io/`
          : `https://${settings.owner}.github.io/${settings.repo}/`);
        const root = base.endsWith('/') ? base : `${base}/`;
        ui.launch.href = `${root}sites/${encodeURIComponent(settings.slug)}/`;
        ui.launch.hidden = false;
        status(t('pagesStudio.published', { path: `sites/${settings.slug}/` }), 'success');
      } else {
        status(t('pagesStudio.committedManual'), 'success');
      }
      staged = null;
      ui.confirmRow.hidden = true;
      ui.confirm.checked = false;
      ui.publish.disabled = true;
    } catch (error) {
      status(error?.message || t('pagesStudio.publishFailed'), 'error');
    } finally {
      setBusy(ui.publish, false);
      ui.preview.disabled = false;
      ui.publish.disabled = !staged || !ui.confirm.checked;
    }
  }

  ui.title.addEventListener('input', () => {
    if (!ui.slug.dataset.edited) ui.slug.value = slugify(ui.title.value);
    invalidateStagedPreview();
  });
  ui.slug.addEventListener('input', () => { ui.slug.dataset.edited = 'true'; invalidateStagedPreview(); });
  ui.repo.addEventListener('input', invalidateStagedPreview);
  ui.branch.addEventListener('input', invalidateStagedPreview);
  ui.host.addEventListener('input', invalidateStagedPreview);
  ui.frequency.addEventListener('input', () => { updateControls(); invalidateStagedPreview(); });
  ui.gain.addEventListener('input', () => { updateControls(); invalidateStagedPreview(); });
  ui.waveform.addEventListener('change', () => { updateControls(); invalidateStagedPreview(); });
  ui.play.addEventListener('click', startPreviewTone);
  ui.stop.addEventListener('click', stopPreviewTone);
  ui.preview.addEventListener('click', () => {
    try { renderPreview(getSettings()); }
    catch (error) { status(error?.message || t('pagesStudio.previewFailed'), 'error'); }
  });
  ui.confirm.addEventListener('change', () => { ui.publish.disabled = !staged || !ui.confirm.checked; });
  ui.publish.addEventListener('click', publish);
  ui.stop.disabled = true;
  ui.repo.value = document.getElementById('targetRepoInput')?.value.trim() || 'onegayunicorn/GitUploader-Pro';
  updateControls();
  window.addEventListener('pagehide', stopPreviewTone, { once: true });
}
