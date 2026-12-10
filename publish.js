const APP_PATHS = [
  'index.html',
  'prompt-engine.html',
  'prompt-engine.js',
  'prompt-engine.css',
  'src/prompt-engine/pipeline.js',
  'src/prompt-engine/promptEngine.js',
  'src/prompt-engine/sourcePipeline.js',
  'local-ai.html',
  'local-ai.js',
  'local-ai.css',
  'virtual-device.html',
  'virtual-device.js',
  'virtual-device.css',
  'virtual-server-dashboard.html',
  'virtual-server-dashboard.js',
  'virtual-server-dashboard.css',
  'src/virtual-device/config.js',
  'src/virtual-device/utils.js',
  'src/virtual-device/device.js',
  'src/virtual-device/controller.js',
  'src/virtual-device/index.js',
  'src/virtual-device/test.js',
  'src/virtual-device/test-runner.js',
  'main.js',
  'repo-hub.js',
  'devtools.js',
  'pages-builder.js',
  'src/publish/pagesPublish.js',
  'src/builder/pagesServerBuilder.js',
  'src/config/virtualHost.js',
  'src/lib/oscillator.js',
  'src/local-ai/inference.js',
  'src/local-ai/kernel.wgsl',
  'src/local-ai/model.json',
  'src/local-ai/ethics.json',
  'server-utilities.html',
  'server-utilities.css',
  'server-utilities.js',
  'src/cors.js',
  'src/ip.js',
  'src/dns.js',
  'src/package.json',
  'src/test-node-utils.cjs',
  'src/server-utils.README.md',
  'src/virtual-server-dashboard/server.js',
  'src/virtual-server-dashboard/oscillator.js',
  'src/virtual-server-dashboard/package.json',
  'src/virtual-server-dashboard/test.js',
  'src/virtual-server-dashboard/README.md',
  'src/virtual-server-dashboard/.env.example',
  'src/virtual-server-dashboard/.gitignore',
  'src/virtual-server-dashboard/Dockerfile',
  'src/virtual-server-dashboard/docker-compose.yml',
  'src/styles/pagesBuilder.css',
  'src/i18n/pagesBuilder.json',
  'publish.js',
  'hosted-localization.js',
  'styles.css',
  'manifest.webmanifest',
  'icon.svg',
  'service-worker.js',
  'locales/en.json',
  'README.md',
];
const PAGES_URL = 'https://onegayunicorn.github.io/GitUploader-Pro/';
const TARGET_OWNER = 'onegayunicorn';
const TARGET_REPO = 'GitUploader-Pro';

export function initializePublisher({ api, t, setBusy }) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    preview: $('publishPreviewButton'), commit: $('publishCommitButton'),
    status: $('publishFileStatus'), list: $('publishFileList'),
    confirmRow: $('publishConfirmRow'), confirm: $('publishConfirm'),
    result: $('publishResult'), resultText: $('publishResultText'), launch: $('pagesLaunchLink'),
  };
  let stagedFiles = [];

  function status(message, kind = '') {
    ui.status.textContent = message;
    ui.status.className = `inline-status ${kind}`;
    ui.status.hidden = !message;
  }

  function updateCommitState() {
    ui.commit.disabled = stagedFiles.length === 0 || !ui.confirm.checked;
  }

  function renderFiles(files) {
    ui.list.replaceChildren();
    const fragment = document.createDocumentFragment();
    files.forEach((file) => {
      const row = document.createElement('div');
      row.className = 'publish-file-row';
      row.setAttribute('role', 'listitem');
      const path = document.createElement('code');
      path.textContent = file.path;
      const size = document.createElement('span');
      size.textContent = `${file.size.toLocaleString()} B`;
      row.append(path, size);
      fragment.append(row);
    });
    ui.list.append(fragment);
    ui.list.hidden = false;
  }

  async function readAppFiles() {
    const files = await Promise.all(APP_PATHS.map(async (path) => {
      const url = new URL(path, document.baseURI);
      if (url.origin !== window.location.origin) throw new Error(t('publish.sameOriginError'));
      const response = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) throw new Error(t('publish.fileReadError', { path }));
      const content = await response.text();
      return { path, content, size: new TextEncoder().encode(content).length };
    }));
    return files;
  }

  async function preview() {
    setBusy(ui.preview, true, 'publish.loading');
    ui.commit.disabled = true;
    ui.result.hidden = true;
    ui.confirmRow.hidden = true;
    ui.confirm.checked = false;
    status(t('publish.reading'), '');
    try {
      stagedFiles = await readAppFiles();
      renderFiles(stagedFiles);
      ui.confirmRow.hidden = false;
      status(t('publish.previewReady', { count: stagedFiles.length }), 'success');
      updateCommitState();
    } catch (error) {
      stagedFiles = [];
      ui.list.replaceChildren();
      ui.list.hidden = true;
      status(error?.message || t('publish.previewFailed'), 'error');
      updateCommitState();
    } finally {
      setBusy(ui.preview, false);
    }
  }

  async function mapLimit(items, limit, worker) {
    let next = 0;
    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        await worker(items[index], index);
      }
    });
    await Promise.all(runners);
  }

  async function publish() {
    if (!stagedFiles.length) return;
    if (!ui.confirm.checked) {
      status(t('publish.confirmRequired'), 'error');
      return;
    }
    if (!window.navigator.onLine) {
      status(t('publish.onlineRequired'), 'error');
      return;
    }
    setBusy(ui.commit, true, 'publish.committing');
    ui.preview.disabled = true;
    ui.result.hidden = true;
    status(t('publish.checkingTarget'), '');
    try {
      const owner = encodeURIComponent(TARGET_OWNER);
      const repo = encodeURIComponent(TARGET_REPO);
      const target = await api(`/repos/${owner}/${repo}`);
      const branchName = target.default_branch;
      if (!branchName) throw new Error(t('publish.noDefaultBranch'));
      const branch = await api(`/repos/${owner}/${repo}/branches/${encodeURIComponent(branchName)}`);
      const parentSha = branch?.commit?.sha;
      const baseTreeSha = branch?.commit?.commit?.tree?.sha;
      if (!parentSha || !baseTreeSha) throw new Error(t('publish.noBaseTree'));

      const treeEntries = [];
      let completed = 0;
      status(t('publish.uploading', { done: 0, total: stagedFiles.length }), '');
      await mapLimit(stagedFiles, 3, async (file) => {
        const blob = await api(`/repos/${owner}/${repo}/git/blobs`, {
          method: 'POST',
          body: JSON.stringify({ content: file.content, encoding: 'utf-8' }),
        });
        treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
        completed += 1;
        status(t('publish.uploading', { done: completed, total: stagedFiles.length }), '');
      });
      const newTree = await api(`/repos/${owner}/${repo}/git/trees`, {
        method: 'POST',
        body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
      });
      const commit = await api(`/repos/${owner}/${repo}/git/commits`, {
        method: 'POST',
        body: JSON.stringify({
          message: t('publish.commitMessage'),
          tree: newTree.sha,
          parents: [parentSha],
        }),
      });
      const refPath = branchName.split('/').map(encodeURIComponent).join('/');
      await api(`/repos/${owner}/${repo}/git/refs/heads/${refPath}`, {
        method: 'PATCH',
        body: JSON.stringify({ sha: commit.sha, force: false }),
      });

      status(t('publish.enablingPages'), '');
      try {
        await api(`/repos/${owner}/${repo}/pages`, {
          method: 'PUT',
          body: JSON.stringify({ source: { branch: branchName, path: '/' } }),
        });
        ui.resultText.textContent = t('publish.done', { count: treeEntries.length });
        ui.launch.href = PAGES_URL;
        ui.launch.hidden = false;
        ui.result.hidden = false;
        status(t('publish.pagesEnabled'), 'success');
      } catch {
        ui.resultText.textContent = t('publish.committedPagesManual');
        ui.launch.hidden = true;
        ui.result.hidden = false;
        status(t('publish.commitOnly'), 'success');
      }
      stagedFiles = [];
      ui.confirmRow.hidden = true;
      ui.confirm.checked = false;
      ui.commit.disabled = true;
    } catch (error) {
      status(error?.message || t('publish.commitFailed'), 'error');
      updateCommitState();
    } finally {
      setBusy(ui.commit, false);
      ui.preview.disabled = false;
      updateCommitState();
    }
  }

  ui.preview.addEventListener('click', preview);
  ui.confirm.addEventListener('change', updateCommitState);
  ui.commit.addEventListener('click', publish);
}
