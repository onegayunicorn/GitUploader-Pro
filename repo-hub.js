export function initializeRepoHub({ t }) {
  document.querySelectorAll('[data-repo-hub-target]').forEach((button) => {
    button.addEventListener('click', () => {
      const repo = button.dataset.repo;
      const target = button.dataset.repoHubTarget;
      const input = document.getElementById(target === 'import' ? 'targetRepoInput' : 'siteRepoInput');
      const section = document.getElementById(target === 'import' ? 'importer' : 'pages-studio');
      const status = document.getElementById('repoHubStatus');
      if (!repo || !input || !section || !status) return;
      input.value = repo;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      status.textContent = t(target === 'import' ? 'repoHub.importSelected' : 'repoHub.pagesSelected', { repo });
      status.hidden = false;
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      input.focus({ preventScroll: true });
    });
  });
}
