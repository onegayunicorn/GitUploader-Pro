export function initializeDeveloperTools({ api, t, isConnected }) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    repo: $('targetRepoInput'), branch: $('targetBranchInput'),
    loadWorkflows: $('loadWorkflowsButton'), workflowStatus: $('workflowStatus'), workflowList: $('workflowList'),
    findPackageWorkflows: $('findPackageWorkflowsButton'), packageWorkflow: $('packageWorkflowSelect'), packageInputs: $('packageInputsInput'),
    buildPackages: $('buildPackagesButton'), packageBuildStatus: $('packageBuildStatus'),
    taskPreview: $('taskPreviewPagesButton'), taskWorkflows: $('taskLoadWorkflowsButton'), taskPublish: $('taskPublishPagesButton'), taskBuildPackages: $('taskBuildPackagesButton'), taskStatus: $('pagesTaskStatus'),
    terminalForm: $('terminalForm'), terminalInput: $('terminalInput'), terminalOutput: $('terminalOutput'), terminalClear: $('terminalClearButton'),
  };
  let cwd = '';
  let output = '';
  let packageWorkflows = new Map();

  function setStatus(message, kind = '') {
    ui.workflowStatus.textContent = message;
    ui.workflowStatus.className = `tool-status ${kind}`;
    ui.workflowStatus.hidden = !message;
  }

  function setTaskStatus(message, kind = '') {
    ui.taskStatus.textContent = message;
    ui.taskStatus.className = `tool-status ${kind}`;
    ui.taskStatus.hidden = !message;
  }

  function goTo(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function mirrorStatus(source) {
    if (!source) return;
    const update = () => {
      if (source.hidden || !source.textContent) return;
      const kind = source.classList.contains('error') ? 'error' : source.classList.contains('success') ? 'success' : '';
      setTaskStatus(source.textContent, kind);
    };
    new MutationObserver(update).observe(source, { attributes: true, childList: true, subtree: true });
    update();
  }

  mirrorStatus($('pagesBuilderStatus'));
  mirrorStatus(ui.workflowStatus);
  mirrorStatus(ui.packageBuildStatus);

  function setPackageStatus(message, kind = '') {
    ui.packageBuildStatus.textContent = message;
    ui.packageBuildStatus.className = `tool-status ${kind}`;
    ui.packageBuildStatus.hidden = !message;
  }

  function targetParts() {
    const value = ui.repo.value.trim();
    const parts = value.split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1] || /\s/.test(value)) throw new Error(t('devtools.repoFormat'));
    return parts.map(encodeURIComponent);
  }

  function appendTerminal(command, result = '') {
    const line = `${t('devtools.prompt')} ${command}${result ? `\n${result}` : ''}`;
    output = `${output}${output ? '\n\n' : ''}${line}`.slice(-36000);
    ui.terminalOutput.textContent = output;
    ui.terminalOutput.scrollTop = ui.terminalOutput.scrollHeight;
  }

  function currentPath(path = '') {
    const requested = String(path || '');
    const pieces = (requested.startsWith('/') ? requested : `${cwd}/${requested}`).split('/').filter(Boolean);
    const clean = [];
    for (const piece of pieces) {
      if (piece === '.') continue;
      if (piece === '..') {
        if (!clean.length) throw new Error(t('devtools.pathBoundary'));
        clean.pop();
      } else {
        if (piece.includes('\0') || piece.includes('\\')) throw new Error(t('devtools.invalidPath'));
        clean.push(piece);
      }
    }
    return clean.join('/');
  }

  async function contents(path = '') {
    const [owner, repo] = targetParts();
    const fullPath = currentPath(path);
    const branch = ui.branch.value.trim();
    const query = branch ? `?ref=${encodeURIComponent(branch)}` : '';
    const endpoint = `/repos/${owner}/${repo}/contents${fullPath ? `/${fullPath.split('/').map(encodeURIComponent).join('/')}` : ''}${query}`;
    return api(endpoint);
  }

  function decodeContent(value) {
    const binary = atob(String(value || '').replace(/\s/g, ''));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  async function readFile(path) {
    const result = await contents(path);
    if (Array.isArray(result) || result.type !== 'file') throw new Error(t('devtools.notAFile'));
    if (result.encoding !== 'base64' || typeof result.content !== 'string') throw new Error(t('devtools.fileUnavailable'));
    return decodeContent(result.content);
  }

  function parseArgs(command) {
    if (/[;|&<>]/.test(command) || command.includes('$(') || command.includes('`')) throw new Error(t('devtools.noShellOperators'));
    return Array.from(command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g), (match) => match[1] ?? match[2] ?? match[3]);
  }

  async function packageInfo(manager, args) {
    if (args.length && !['run', 'scripts', 'list'].includes(args[0])) {
      return t('devtools.packageReadOnly');
    }
    const content = await readFile('package.json');
    const pkg = JSON.parse(content);
    const scripts = pkg && typeof pkg.scripts === 'object' && pkg.scripts ? pkg.scripts : {};
    const names = Object.keys(scripts);
    const listing = names.length ? names.map((name) => `  ${name}  ${scripts[name]}`).join('\n') : t('devtools.noScripts');
    return `${t('devtools.packageFound', { manager })}\n${listing}\n\n${t('devtools.packageBoundary')}`;
  }

  async function runCommand(raw) {
    const args = parseArgs(raw.trim());
    if (!args.length) return '';
    const [command, ...rest] = args;
    if (command === 'help') return t('devtools.helpText');
    if (command === 'pwd') return `/${cwd}`;
    if (command === 'whoami') return isConnected() ? t('devtools.connected') : t('devtools.disconnected');
    if (command === 'date') return new Date().toLocaleString();
    if (command === 'echo') return rest.join(' ');
    if (command === 'cd') {
      cwd = rest[0] === '/' ? '' : currentPath(rest[0] || '/');
      return `/${cwd}`;
    }
    if (command === 'ls' || command === 'dir') {
      const entries = await contents(rest.join(' '));
      if (!Array.isArray(entries)) return `${entries.name || 'file'}  ${entries.type || ''}`;
      if (!entries.length) return t('devtools.emptyDirectory');
      return entries.map((entry) => `${entry.type === 'dir' ? '[dir] ' : '       '}${entry.name}${entry.type === 'file' ? `  ${entry.size} B` : ''}`).join('\n');
    }
    if (command === 'cat' || command === 'get') {
      if (!rest.length) return t('devtools.pathRequired');
      const text = await readFile(rest.join(' '));
      return text.length > 12000 ? `${text.slice(0, 12000)}\n\n${t('devtools.outputTruncated')}` : text;
    }
    if (command === 'npm' || command === 'pkg') return packageInfo(command, rest);
    if (command === 'git' && rest[0] === 'status') {
      const [owner, repo] = ui.repo.value.trim().split('/');
      return t('devtools.gitStatus', { repo: `${owner}/${repo}`, branch: ui.branch.value.trim() || t('devtools.defaultBranch') });
    }
    if (command === 'build' || command === 'run') return t('devtools.remoteBuildHint');
    return t('devtools.unknownCommand', { command });
  }

  async function loadWorkflows() {
    if (!isConnected()) { setStatus(t('devtools.connectFirst'), 'error'); return; }
    let owner; let repo;
    try { [owner, repo] = targetParts(); } catch (error) { setStatus(error.message, 'error'); return; }
    ui.loadWorkflows.disabled = true;
    ui.workflowList.replaceChildren();
    ui.workflowList.hidden = true;
    setStatus(t('devtools.loadingWorkflows'));
    try {
      const data = await api(`/repos/${owner}/${repo}/actions/workflows?per_page=100`);
      const workflows = Array.isArray(data?.workflows) ? data.workflows : [];
      if (!workflows.length) { setStatus(t('devtools.noWorkflows'), ''); return; }
      const fragment = document.createDocumentFragment();
      workflows.forEach((workflow) => {
        const row = document.createElement('article');
        row.className = 'workflow-row';
        const info = document.createElement('div');
        info.className = 'workflow-copy';
        const name = document.createElement('strong');
        name.textContent = workflow.name || workflow.path || t('devtools.unnamedWorkflow');
        const detail = document.createElement('span');
        detail.textContent = `${workflow.path || ''} · ${workflow.state || ''}`;
        info.append(name, detail);
        const run = document.createElement('button');
        run.className = 'button button-small button-primary';
        run.type = 'button';
        run.textContent = t('devtools.runWorkflow');
        run.disabled = workflow.state !== 'active';
        run.addEventListener('click', () => dispatchWorkflow(owner, repo, workflow, run));
        row.append(info, run);
        fragment.append(row);
      });
      ui.workflowList.append(fragment);
      ui.workflowList.hidden = false;
      setStatus(t('devtools.workflowCount', { count: workflows.length }), 'success');
    } catch (error) {
      setStatus(error?.message || t('devtools.workflowFailed'), 'error');
    } finally {
      ui.loadWorkflows.disabled = false;
    }
  }

  async function dispatchWorkflow(owner, repo, workflow, button) {
    if (!isConnected()) { setStatus(t('devtools.connectFirst'), 'error'); return; }
    const original = button.textContent;
    button.disabled = true;
    button.textContent = t('devtools.dispatching');
    try {
      const target = await api(`/repos/${owner}/${repo}`);
      const ref = ui.branch.value.trim() || target.default_branch;
      if (!ref) throw new Error(t('devtools.noBranch'));
      await api(`/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflow.id)}/dispatches`, {
        method: 'POST', body: JSON.stringify({ ref }),
      });
      setStatus(t('devtools.dispatched', { name: workflow.name || workflow.path, ref }), 'success');
    } catch (error) {
      setStatus(error?.message || t('devtools.dispatchFailed'), 'error');
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  async function findPackageWorkflows() {
    if (!isConnected()) { setPackageStatus(t('devtools.connectFirst'), 'error'); return; }
    let owner; let repo;
    try { [owner, repo] = targetParts(); } catch (error) { setPackageStatus(error.message, 'error'); return; }
    ui.findPackageWorkflows.disabled = true;
    ui.buildPackages.disabled = true;
    ui.packageWorkflow.replaceChildren(new Option(t('devtools.searchingPackageWorkflows'), ''));
    ui.packageWorkflow.disabled = true;
    packageWorkflows = new Map();
    setPackageStatus(t('devtools.searchingPackageWorkflows'));
    try {
      const [workflowData, repository] = await Promise.all([
        api(`/repos/${owner}/${repo}/actions/workflows?per_page=100`),
        api(`/repos/${owner}/${repo}`),
      ]);
      const workflows = Array.isArray(workflowData?.workflows) ? workflowData.workflows : [];
      const candidates = workflows.filter((workflow) => workflow.state === 'active'
        && /(?:package|build|release|artifact|bundle|binary|distribution)/i.test(`${workflow.name || ''} ${workflow.path || ''}`)
        && typeof workflow.path === 'string');
      const ref = ui.branch.value.trim() || repository.default_branch;
      if (!ref) throw new Error(t('devtools.noBranch'));
      const manual = [];
      for (const workflow of candidates) {
        const path = workflow.path.split('/').map(encodeURIComponent).join('/');
        try {
          const file = await api(`/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`);
          const yaml = file?.encoding === 'base64' ? decodeContent(file.content) : '';
          if (/(?:^|\n)\s*(?:['"]workflow_dispatch['"]|workflow_dispatch)\s*:/m.test(yaml)) manual.push(workflow);
        } catch { /* Offer only workflows whose source can be checked. */ }
      }
      if (!manual.length) {
        ui.packageWorkflow.replaceChildren(new Option(t('devtools.packageWorkflowEmpty'), ''));
        setPackageStatus(t('devtools.noPackageWorkflows'));
        return;
      }
      const fragment = document.createDocumentFragment();
      fragment.append(new Option(t('devtools.choosePackageWorkflow'), ''));
      manual.forEach((workflow) => {
        packageWorkflows.set(String(workflow.id), workflow);
        fragment.append(new Option(`${workflow.name || workflow.path} · ${workflow.path}`, String(workflow.id)));
      });
      ui.packageWorkflow.replaceChildren(fragment);
      ui.packageWorkflow.disabled = false;
      setPackageStatus(t('devtools.packageWorkflowsFound', { count: manual.length }), 'success');
    } catch (error) {
      ui.packageWorkflow.replaceChildren(new Option(t('devtools.packageWorkflowEmpty'), ''));
      setPackageStatus(error?.message || t('devtools.packageWorkflowsFailed'), 'error');
    } finally {
      ui.findPackageWorkflows.disabled = false;
    }
  }

  async function buildPackages() {
    if (!isConnected()) { setPackageStatus(t('devtools.connectFirst'), 'error'); return; }
    let owner; let repo;
    try { [owner, repo] = targetParts(); } catch (error) { setPackageStatus(error.message, 'error'); return; }
    const workflow = packageWorkflows.get(ui.packageWorkflow.value);
    if (!workflow) { setPackageStatus(t('devtools.choosePackageWorkflow'), 'error'); return; }
    let inputs = {};
    const rawInputs = ui.packageInputs.value.trim();
    if (rawInputs) {
      try {
        inputs = JSON.parse(rawInputs);
        if (!inputs || Array.isArray(inputs) || typeof inputs !== 'object'
          || Object.values(inputs).some((value) => !['string', 'number', 'boolean'].includes(typeof value))) throw new Error();
        inputs = Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, String(value)]));
      } catch {
        setPackageStatus(t('devtools.invalidPackageInputs'), 'error');
        return;
      }
    }
    ui.buildPackages.disabled = true;
    ui.findPackageWorkflows.disabled = true;
    setPackageStatus(t('devtools.packageBuildStarting'));
    try {
      const repository = await api(`/repos/${owner}/${repo}`);
      const ref = ui.branch.value.trim() || repository.default_branch;
      if (!ref) throw new Error(t('devtools.noBranch'));
      await api(`/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(workflow.id)}/dispatches`, {
        method: 'POST', body: JSON.stringify({ ref, inputs }),
      });
      setPackageStatus(t('devtools.packageBuildDispatched', { name: workflow.name || workflow.path, ref }), 'success');
    } catch (error) {
      setPackageStatus(error?.message || t('devtools.packageBuildFailed'), 'error');
    } finally {
      ui.buildPackages.disabled = !packageWorkflows.has(ui.packageWorkflow.value);
      ui.findPackageWorkflows.disabled = false;
    }
  }

  ui.loadWorkflows.addEventListener('click', loadWorkflows);
  ui.findPackageWorkflows.addEventListener('click', findPackageWorkflows);
  ui.packageWorkflow.addEventListener('change', () => {
    ui.buildPackages.disabled = !packageWorkflows.has(ui.packageWorkflow.value);
  });
  ui.buildPackages.addEventListener('click', buildPackages);
  ui.taskPreview.addEventListener('click', () => {
    goTo('pages-studio');
    $('pagesPreviewButton').click();
    setTaskStatus(t('pagesBuilder.previewStarted'));
  });
  ui.taskWorkflows.addEventListener('click', () => {
    goTo('developer-tools');
    ui.loadWorkflows.click();
  });
  ui.taskBuildPackages.addEventListener('click', () => {
    goTo('developer-tools');
    ui.findPackageWorkflows.click();
  });
  ui.taskPublish.addEventListener('click', () => {
    goTo('pages-studio');
    const publishButton = $('pagesPublishButton');
    const confirmation = $('pagesConfirm');
    if (publishButton.disabled) {
      setTaskStatus(t('pagesBuilder.reviewBeforePublish'), 'error');
      $('pagesPreviewButton').focus({ preventScroll: true });
      return;
    }
    if (!confirmation.checked) {
      setTaskStatus(t('pagesBuilder.reviewBeforePublish'), 'error');
      confirmation.focus({ preventScroll: true });
      return;
    }
    setTaskStatus(t('pagesBuilder.publishStarted'));
    publishButton.click();
  });
  ui.terminalForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const command = ui.terminalInput.value.trim();
    if (!command) return;
    ui.terminalInput.value = '';
    if (command === 'clear') { output = ''; ui.terminalOutput.textContent = ''; return; }
    ui.terminalInput.disabled = true;
    try { appendTerminal(command, await runCommand(command)); }
    catch (error) { appendTerminal(command, error?.message || t('devtools.commandFailed')); }
    finally { ui.terminalInput.disabled = false; ui.terminalInput.focus(); }
  });
  ui.terminalClear.addEventListener('click', () => { output = ''; ui.terminalOutput.textContent = t('devtools.terminalWelcome'); });
  ui.terminalOutput.textContent = t('devtools.terminalWelcome');
}
