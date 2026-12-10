import { initializePublisher } from './publish.js';
import { initializeHostedTranslations } from './hosted-localization.js';
import { initializeDeveloperTools } from './devtools.js';
import { initializePagesBuilder } from './pages-builder.js';
import { initializeRepoHub } from './repo-hub.js';

document.addEventListener('DOMContentLoaded', async () => {
  const t = await initializeHostedTranslations();
  const $ = (id) => document.getElementById(id);
  const ui = {
    authForm: $('authForm'), tokenInput: $('tokenInput'), connectButton: $('connectButton'), disconnectButton: $('disconnectButton'),
    connectionState: $('connectionState'), searchForm: $('searchForm'), searchInput: $('searchInput'), searchButton: $('searchButton'),
    searchStatus: $('searchStatus'), repoResults: $('repoResults'), selectedSource: $('selectedSource'), selectedRepoName: $('selectedRepoName'),
    selectedRepoMeta: $('selectedRepoMeta'), clearSourceButton: $('clearSourceButton'), targetRepoInput: $('targetRepoInput'),
    targetBranchInput: $('targetBranchInput'), namespacePreview: $('namespacePreview'), previewButton: $('previewButton'),
    manifestPanel: $('manifestPanel'), manifestSummary: $('manifestSummary'), clearManifestButton: $('clearManifestButton'),
    selectAllFiles: $('selectAllFiles'), selectionCount: $('selectionCount'), destinationPath: $('destinationPath'), manifestList: $('manifestList'),
    commitMessageInput: $('commitMessageInput'), commitButton: $('commitButton'), appStatus: $('appStatus'), installButton: $('installButton'),
  };
  let token = '';
  let user = null;
  let source = null;
  let manifest = [];
  let installPrompt = null;
  const MAX_FILES = 300;
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

  function setBusy(button, busy, busyTextKey) {
    if (!button) return;
    if (busy) {
      button._originalContent = Array.from(button.childNodes, (node) => node.cloneNode(true));
      button.disabled = true;
      if (busyTextKey) button.replaceChildren(document.createTextNode(t(busyTextKey)));
    } else {
      button.disabled = false;
      if (button._originalContent) {
        button.replaceChildren(...button._originalContent);
        delete button._originalContent;
      }
    }
  }

  function showStatus(message, kind = 'info', link) {
    ui.appStatus.replaceChildren();
    ui.appStatus.className = `app-status ${kind}`;
    ui.appStatus.append(document.createTextNode(message));
    if (link) {
      ui.appStatus.append(document.createTextNode(' '));
      const anchor = document.createElement('a');
      anchor.href = link.href;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = t('status.viewCommit');
      ui.appStatus.append(anchor);
    }
    ui.appStatus.hidden = false;
  }

  function showSearchStatus(message, kind = '') {
    ui.searchStatus.textContent = message;
    ui.searchStatus.className = `inline-status ${kind}`;
    ui.searchStatus.hidden = !message;
  }

  function encodePart(value) { return encodeURIComponent(String(value)); }
  function apiUrl(path) { return `https://api.github.com${path}`; }

  async function api(path, options = {}) {
    if (!token) throw new Error(t('errors.connectFirst'));
    let response;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      response = await fetch(apiUrl(path), {
        ...options,
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error(t('errors.timeout'));
      throw new Error(t('errors.network'));
    } finally {
      window.clearTimeout(timer);
    }
    let payload = null;
    try { payload = await response.json(); } catch { /* Some API errors have no JSON body. */ }
    if (!response.ok) {
      const detail = typeof payload?.message === 'string' ? payload.message : '';
      if (response.status === 401) throw new Error(t('errors.badToken'));
      if (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') throw new Error(t('errors.rateLimit'));
      if (response.status === 404) throw new Error(t('errors.notFound'));
      if (response.status === 409) throw new Error(t('errors.conflict'));
      throw new Error(detail ? t('errors.githubDetail', { detail }) : t('errors.githubGeneric', { status: response.status }));
    }
    return payload;
  }

  function setConnected(nextUser) {
    user = nextUser;
    ui.connectionState.textContent = t('connect.connected', { login: nextUser.login });
    ui.connectionState.classList.add('connected');
    ui.connectButton.hidden = true;
    ui.tokenInput.hidden = true;
    ui.tokenInput.required = false;
    ui.disconnectButton.hidden = false;
    ui.previewButton.disabled = !source || !ui.targetRepoInput.value.trim();
    ui.searchInput.disabled = false;
    ui.searchButton.disabled = false;
  }

  function disconnect() {
    token = '';
    user = null;
    source = null;
    manifest = [];
    ui.tokenInput.value = '';
    ui.tokenInput.hidden = false;
    ui.tokenInput.required = true;
    ui.connectButton.hidden = false;
    ui.connectButton.disabled = false;
    ui.disconnectButton.hidden = true;
    ui.connectionState.textContent = t('connect.disconnected');
    ui.connectionState.classList.remove('connected');
    ui.searchInput.disabled = true;
    ui.searchButton.disabled = true;
    ui.repoResults.replaceChildren();
    ui.repoResults.hidden = true;
    ui.selectedSource.hidden = true;
    ui.manifestPanel.hidden = true;
    ui.previewButton.disabled = true;
    ui.commitButton.disabled = true;
    showSearchStatus('');
    showStatus(t('status.disconnected'), 'info');
  }

  function safeNamespace(owner, repo) {
    const slug = (value) => value.normalize('NFKC').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 80) || 'repository';
    return `vendor/${slug(owner)}-${slug(repo)}/`;
  }

  function updateNamespace() {
    ui.namespacePreview.textContent = source ? safeNamespace(source.owner.login, source.name) : 'vendor/{owner}-{repo}/';
    ui.previewButton.disabled = !(token && source && ui.targetRepoInput.value.trim());
  }

  function chooseSource(repo) {
    source = repo;
    manifest = [];
    ui.selectedRepoName.textContent = repo.full_name;
    ui.selectedRepoMeta.textContent = `${repo.private ? t('source.private') : t('source.public')} · ${t('source.defaultBranch', { branch: repo.default_branch || '—' })}`;
    ui.selectedSource.hidden = false;
    ui.repoResults.hidden = true;
    ui.manifestPanel.hidden = true;
    ui.commitButton.disabled = true;
    ui.commitMessageInput.value = t('manifest.defaultCommit', { repo: repo.full_name });
    ui.searchStatus.hidden = true;
    updateNamespace();
    showStatus(t('status.sourceSelected', { repo: repo.full_name }), 'success');
  }

  function renderRepos(repos) {
    ui.repoResults.replaceChildren();
    if (!repos.length) {
      ui.repoResults.hidden = true;
      showSearchStatus(t('source.noResults'), '');
      return;
    }
    const fragment = document.createDocumentFragment();
    repos.forEach((repo) => {
      const row = document.createElement('div');
      row.className = 'repo-result';
      const copy = document.createElement('div');
      copy.className = 'repo-result-copy';
      const name = document.createElement('strong');
      name.textContent = repo.full_name || `${repo.owner?.login || 'unknown'}/${repo.name || 'repository'}`;
      const description = document.createElement('span');
      description.textContent = repo.description || t('source.noDescription');
      copy.append(name, description);
      const badge = document.createElement('span');
      badge.className = 'repo-badge';
      badge.textContent = repo.private ? t('source.private') : t('source.public');
      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'repo-select';
      select.textContent = t('source.select');
      select.setAttribute('aria-label', t('source.selectAria', { repo: repo.full_name }));
      select.addEventListener('click', () => chooseSource(repo));
      row.append(copy, badge, select);
      fragment.append(row);
    });
    ui.repoResults.append(fragment);
    ui.repoResults.hidden = false;
    showSearchStatus(t('source.resultsCount', { count: repos.length }), 'success');
  }

  async function searchRepos(query) {
    const data = await api(`/search/repositories?q=${encodePart(query)}&per_page=30&sort=updated`);
    return Array.isArray(data.items) ? data.items : [];
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function safeGitPath(path) {
    return typeof path === 'string' && path.length > 0 && !path.startsWith('/') && !path.includes('\\') && !path.split('/').some((part) => part === '..' || part === '.' || part === '');
  }

  function updateSelection() {
    const checks = Array.from(ui.manifestList.querySelectorAll('input[type="checkbox"]'));
    const selected = checks.filter((input) => input.checked).length;
    ui.selectionCount.textContent = t('manifest.selectedCount', { selected, total: checks.length });
    ui.selectAllFiles.checked = checks.length > 0 && selected === checks.length;
    ui.selectAllFiles.indeterminate = selected > 0 && selected < checks.length;
    ui.commitButton.disabled = selected === 0;
  }

  function renderManifest() {
    ui.manifestList.replaceChildren();
    const fragment = document.createDocumentFragment();
    manifest.forEach((entry, index) => {
      const row = document.createElement('label');
      row.className = 'file-row';
      row.setAttribute('role', 'listitem');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = true;
      checkbox.dataset.index = String(index);
      checkbox.setAttribute('aria-label', t('manifest.includeFile', { path: entry.path }));
      checkbox.addEventListener('change', updateSelection);
      const path = document.createElement('code');
      path.textContent = entry.path;
      const size = document.createElement('span');
      size.className = 'file-size';
      size.textContent = formatBytes(entry.size);
      row.append(checkbox, path, size);
      if (entry.path.startsWith('.github/workflows/')) {
        const note = document.createElement('span');
        note.className = 'file-warning';
        note.textContent = t('manifest.nestedWorkflow');
        row.append(note);
      }
      fragment.append(row);
    });
    ui.manifestList.append(fragment);
    ui.destinationPath.textContent = safeNamespace(source.owner.login, source.name);
    const totalBytes = manifest.reduce((sum, entry) => sum + (entry.size || 0), 0);
    ui.manifestSummary.textContent = t('manifest.summary', {
      branch: source.default_branch,
      count: manifest.length,
      size: formatBytes(totalBytes),
    });
    ui.manifestPanel.hidden = false;
    updateSelection();
  }

  async function loadManifest() {
    if (!source || !token) return;
    ui.manifestPanel.hidden = true;
    ui.commitButton.disabled = true;
    setBusy(ui.previewButton, true, 'target.loadingPreview');
    showStatus(t('status.readingManifest'), 'info');
    try {
      const repo = await api(`/repos/${encodePart(source.owner.login)}/${encodePart(source.name)}`);
      if (!repo.default_branch) throw new Error(t('errors.noDefaultBranch'));
      const branch = await api(`/repos/${encodePart(source.owner.login)}/${encodePart(source.name)}/branches/${encodePart(repo.default_branch)}`);
      const treeSha = branch?.commit?.commit?.tree?.sha;
      if (!treeSha) throw new Error(t('errors.noTree'));
      const tree = await api(`/repos/${encodePart(source.owner.login)}/${encodePart(source.name)}/git/trees/${encodePart(treeSha)}?recursive=1`);
      if (tree.truncated) throw new Error(t('errors.treeTruncated'));
      const files = (Array.isArray(tree.tree) ? tree.tree : []).filter((entry) => entry.type === 'blob' && safeGitPath(entry.path));
      if (!files.length) throw new Error(t('errors.noFiles'));
      if (files.length > MAX_FILES) throw new Error(t('errors.tooManyFiles', { max: MAX_FILES, count: files.length }));
      source = { ...source, default_branch: repo.default_branch, sourceHead: branch.commit.sha };
      manifest = files.map((entry) => ({
        path: entry.path,
        sha: entry.sha,
        size: Number.isFinite(entry.size) ? entry.size : 0,
        mode: ['100644', '100755', '120000'].includes(entry.mode) ? entry.mode : '100644',
      }));
      renderManifest();
      showStatus(t('status.manifestReady', { count: manifest.length }), 'success');
    } catch (error) {
      showStatus(error.message || t('errors.previewFailed'), 'error');
    } finally {
      setBusy(ui.previewButton, false);
      updateNamespace();
    }
  }

  function selectedEntries() {
    const checks = Array.from(ui.manifestList.querySelectorAll('input[type="checkbox"]'));
    return checks.filter((input) => input.checked).map((input) => manifest[Number(input.dataset.index)]).filter(Boolean);
  }

  function validateTarget() {
    const target = ui.targetRepoInput.value.trim();
    const parts = target.split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1] || /\s/.test(target)) throw new Error(t('errors.targetFormat'));
    const branch = ui.targetBranchInput.value.trim();
    if (branch && (branch.startsWith('-') || branch.includes('..') || branch.endsWith('/') || branch.includes(' '))) throw new Error(t('errors.branchFormat'));
    return { owner: parts[0], repo: parts[1], branch };
  }

  async function mapLimit(items, limit, worker) {
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        await worker(items[index], index);
      }
    });
    await Promise.all(workers);
  }

  async function commitSnapshot() {
    const entries = selectedEntries();
    if (!entries.length) return;
    let target;
    try { target = validateTarget(); } catch (error) { showStatus(error.message, 'error'); return; }
    const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
    const oversized = entries.find((entry) => entry.size > MAX_FILE_BYTES);
    if (oversized) {
      showStatus(t('errors.fileTooLarge', { path: oversized.path, size: formatBytes(oversized.size), max: formatBytes(MAX_FILE_BYTES) }), 'error');
      return;
    }
    if (totalBytes > MAX_TOTAL_BYTES) {
      showStatus(t('errors.totalTooLarge', { size: formatBytes(totalBytes), max: formatBytes(MAX_TOTAL_BYTES) }), 'error');
      return;
    }
    const message = ui.commitMessageInput.value.trim();
    if (!message) { showStatus(t('errors.commitMessage'), 'error'); ui.commitMessageInput.focus(); return; }
    setBusy(ui.commitButton, true, 'manifest.committing');
    ui.previewButton.disabled = true;
    showStatus(t('status.checkTarget'), 'info');
    try {
      const targetRepo = await api(`/repos/${encodePart(target.owner)}/${encodePart(target.repo)}`);
      target.branch = target.branch || targetRepo.default_branch;
      if (!target.branch) throw new Error(t('errors.targetBranchMissing'));
      ui.targetBranchInput.value = target.branch;
      const targetBranch = await api(`/repos/${encodePart(target.owner)}/${encodePart(target.repo)}/branches/${encodePart(target.branch)}`);
      const parentSha = targetBranch?.commit?.sha;
      const baseTreeSha = targetBranch?.commit?.commit?.tree?.sha;
      if (!parentSha || !baseTreeSha) throw new Error(t('errors.targetBranchMissing'));
      const treeEntries = [];
      let finished = 0;
      showStatus(t('status.uploading', { done: 0, total: entries.length }), 'info');
      await mapLimit(entries, 3, async (entry) => {
        const sourceBlob = await api(`/repos/${encodePart(source.owner.login)}/${encodePart(source.name)}/git/blobs/${encodePart(entry.sha)}`);
        if (sourceBlob.encoding !== 'base64' || typeof sourceBlob.content !== 'string' || !sourceBlob.content.length) {
          throw new Error(t('errors.blobUnavailable', { path: entry.path }));
        }
        const targetBlob = await api(`/repos/${encodePart(target.owner)}/${encodePart(target.repo)}/git/blobs`, {
          method: 'POST', body: JSON.stringify({ content: sourceBlob.content, encoding: 'base64' }),
        });
        treeEntries.push({
          path: `${safeNamespace(source.owner.login, source.name)}${entry.path}`,
          mode: entry.mode,
          type: 'blob',
          sha: targetBlob.sha,
        });
        finished += 1;
        showStatus(t('status.uploading', { done: finished, total: entries.length }), 'info');
      });
      const newTree = await api(`/repos/${encodePart(target.owner)}/${encodePart(target.repo)}/git/trees`, {
        method: 'POST', body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
      });
      const commit = await api(`/repos/${encodePart(target.owner)}/${encodePart(target.repo)}/git/commits`, {
        method: 'POST', body: JSON.stringify({ message, tree: newTree.sha, parents: [parentSha] }),
      });
      await api(`/repos/${encodePart(target.owner)}/${encodePart(target.repo)}/git/refs/heads/${target.branch.split('/').map(encodePart).join('/')}`, {
        method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }),
      });
      const commitUrl = commit.html_url || `${targetRepo.html_url}/commit/${commit.sha}`;
      showStatus(t('status.commitDone', { count: treeEntries.length, path: safeNamespace(source.owner.login, source.name) }), 'success', { href: commitUrl });
    } catch (error) {
      showStatus(error.message || t('errors.commitFailed'), 'error');
    } finally {
      setBusy(ui.commitButton, false);
      updateSelection();
      updateNamespace();
    }
  }

  ui.authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const candidate = ui.tokenInput.value.trim();
    if (!candidate) return;
    token = candidate;
    setBusy(ui.connectButton, true, 'connect.connecting');
    try {
      const account = await api('/user');
      if (!account?.login) throw new Error(t('errors.accountUnavailable'));
      setConnected(account);
      ui.tokenInput.value = '';
      showStatus(t('status.connected', { login: account.login }), 'success');
    } catch (error) {
      token = '';
      showStatus(error.message || t('errors.badToken'), 'error');
    } finally {
      setBusy(ui.connectButton, false);
    }
  });

  ui.disconnectButton.addEventListener('click', disconnect);
  ui.searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!token) { showSearchStatus(t('errors.connectFirst'), 'error'); return; }
    const query = ui.searchInput.value.trim();
    if (query.length < 2) { showSearchStatus(t('source.searchMinimum'), 'error'); return; }
    setBusy(ui.searchButton, true, 'source.searching');
    ui.repoResults.hidden = true;
    showSearchStatus(t('source.searchingStatus'), '');
    try {
      renderRepos(await searchRepos(query));
    } catch (error) {
      showSearchStatus(error.message || t('errors.searchFailed'), 'error');
    } finally {
      setBusy(ui.searchButton, false);
    }
  });

  ui.clearSourceButton.addEventListener('click', () => {
    source = null;
    manifest = [];
    ui.selectedSource.hidden = true;
    ui.manifestPanel.hidden = true;
    ui.commitButton.disabled = true;
    updateNamespace();
    showStatus(t('status.sourceCleared'), 'info');
  });
  ui.targetRepoInput.addEventListener('input', updateNamespace);
  ui.targetBranchInput.addEventListener('input', updateNamespace);
  ui.previewButton.addEventListener('click', loadManifest);
  ui.clearManifestButton.addEventListener('click', () => {
    manifest = [];
    ui.manifestPanel.hidden = true;
    ui.commitButton.disabled = true;
    showStatus(t('status.previewCleared'), 'info');
  });
  ui.selectAllFiles.addEventListener('change', () => {
    ui.manifestList.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = ui.selectAllFiles.checked; });
    updateSelection();
  });
  ui.commitButton.addEventListener('click', commitSnapshot);
  ui.targetRepoInput.addEventListener('change', () => { if (ui.targetRepoInput.value.includes('/')) ui.targetRepoInput.value = ui.targetRepoInput.value.trim(); });

  initializePublisher({ api, t, setBusy });
  initializeDeveloperTools({ api, t, isConnected: () => Boolean(token) });
  initializePagesBuilder({ api, t, setBusy });
  initializeRepoHub({ t });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    ui.installButton.hidden = false;
  });
  ui.installButton.addEventListener('click', async () => {
    if (!installPrompt) {
      showStatus(t('status.installInstructions'), 'info');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') ui.installButton.hidden = true;
      else showStatus(t('status.installInstructions'), 'info');
    } catch {
      showStatus(t('status.installUnavailable'), 'info');
    } finally {
      installPrompt = null;
    }
  });
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) ui.installButton.hidden = true;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => { /* Offline support is optional where service workers are unavailable. */ });
  }
  ui.searchInput.disabled = true;
  ui.searchButton.disabled = true;
});
