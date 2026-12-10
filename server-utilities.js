import { initializeHostedTranslations } from './hosted-localization.js';

let translate = (key) => key;

async function startPage() {
  translate = await initializeHostedTranslations();
  const button = document.getElementById('copyCommandButton');
  const command = document.getElementById('testCommand');
  const status = document.getElementById('copyStatus');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command.textContent.trim());
      status.textContent = translate('serverUtils.copied');
      status.className = 'copy-status';
      status.hidden = false;
    } catch {
      status.textContent = translate('serverUtils.copyFailed');
      status.className = 'copy-status error';
      status.hidden = false;
    }
  });
}

startPage().catch(() => {
  const status = document.getElementById('copyStatus');
  if (status) {
    status.textContent = translate('serverUtils.startupFailed');
    status.className = 'copy-status error';
    status.hidden = false;
  }
});
