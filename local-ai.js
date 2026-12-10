import { initializeHostedTranslations } from './hosted-localization.js';
import { createWebGPUDevice, loadModel, runCpuInference, runWebGPUInference } from './src/local-ai/inference.js';

const $ = (id) => document.getElementById(id);
const ui = {
  form: $('inferenceForm'), inputOne: $('inputOne'), inputTwo: $('inputTwo'), run: $('runButton'),
  runtime: $('runtimeStatus'), runtimeDot: $('runtimeDot'), status: $('runStatus'),
  badge: $('backendBadge'), empty: $('resultEmpty'), values: $('resultValues'),
  outputOne: $('outputOne'), outputTwo: $('outputTwo'),
};
let translate = (key) => key;
let model = null;
let device = null;

function showStatus(message, isError = false) {
  ui.status.textContent = message;
  ui.status.classList.toggle('error', isError);
  ui.status.hidden = !message;
}

function setRuntime(message, mode) {
  ui.runtime.textContent = message;
  ui.runtimeDot.className = `runtime-dot ${mode}`.trim();
}

function prettyNumber(value) {
  if (!Number.isFinite(value)) return '—';
  return Number(value.toPrecision(7)).toString();
}

async function start() {
  try {
    translate = await initializeHostedTranslations();
  } catch {
    // English text remains visible if localization is unavailable.
  }
  try {
    model = await loadModel();
    try {
      device = await createWebGPUDevice();
    } catch {
      device = null;
    }
    if (device) setRuntime(translate('localAI.webgpuReady'), 'ready');
    else setRuntime(translate('localAI.cpuReady'), 'fallback');
    ui.run.disabled = false;
  } catch {
    setRuntime(translate('localAI.modelFailed'), 'fallback');
    showStatus(translate('localAI.modelFailed'), true);
    ui.run.disabled = true;
  }
}

ui.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!model) return;
  const input = [Number(ui.inputOne.value), Number(ui.inputTwo.value)];
  if (!input.every(Number.isFinite)) {
    showStatus(translate('localAI.invalidInput'), true);
    return;
  }
  ui.run.disabled = true;
  showStatus(translate('localAI.running'));
  try {
    let result;
    if (device) {
      try {
        result = await runWebGPUInference(device, model, input);
        ui.badge.textContent = translate('localAI.webgpuBadge');
      } catch {
        result = runCpuInference(model, input);
        ui.badge.textContent = translate('localAI.cpuBadge');
        setRuntime(translate('localAI.cpuFallback'), 'fallback');
      }
    } else {
      result = runCpuInference(model, input);
      ui.badge.textContent = translate('localAI.cpuBadge');
    }
    ui.outputOne.textContent = prettyNumber(result[0]);
    ui.outputTwo.textContent = prettyNumber(result[1]);
    ui.empty.hidden = true;
    ui.values.hidden = false;
    showStatus(translate('localAI.complete'));
  } catch {
    showStatus(translate('localAI.inferenceFailed'), true);
  } finally {
    ui.run.disabled = false;
  }
});

window.addEventListener('pagehide', () => {
  try { device?.destroy(); } catch { /* GPU device may already be lost. */ }
});

start();
