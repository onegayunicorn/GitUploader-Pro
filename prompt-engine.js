import { initializeHostedTranslations } from './hosted-localization.js';

const TEXT_MODEL_ID = 'dc2db118-7888-466a-a8d1-bf9d96bab4b6';
let currentTranslate = (key) => key;

/** A small provider-agnostic prompt wrapper. Supply a function that returns text. */
export class PromptEngine {
  constructor(generateFn, defaultOptions = {}) {
    if (typeof generateFn !== 'function') throw new TypeError('generateFn must be a function.');
    this._generateFn = generateFn;
    this._defaultOptions = { ...defaultOptions };
  }

  setDefaultOptions(options) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('Options must be an object.');
    }
    this._defaultOptions = { ...this._defaultOptions, ...options };
  }

  async generate(prompt, overrideOptions = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a prompt first.');
    const options = { ...this._defaultOptions, ...overrideOptions };
    const result = await this._generateFn(prompt.trim(), options);
    if (typeof result !== 'string') throw new Error('The generator returned no text.');
    return result.trim();
  }
}

function createMiniappsGenerator() {
  return async (prompt, options = {}) => {
    if (!window.miniappsAI?.callModel || !window.miniappsAI?.extractText) {
      throw new Error('AI generation is not available in this app session.');
    }
    const styleGuide = {
      concise: 'Keep the response brief and focused.',
      balanced: 'Give a useful answer with enough explanation to act on.',
      detailed: 'Give a thorough, well-structured answer with practical details.',
    }[options.responseStyle] || 'Give a useful answer with enough explanation to act on.';
    const systemText = [options.instructions?.trim(), styleGuide].filter(Boolean).join('\n\n');
    const userText = options.context?.trim()
      ? `Context:\n${options.context.trim()}\n\nTask:\n${prompt}`
      : prompt;
    const messages = [];
    if (systemText) messages.push({ role: 'system', content: systemText });
    messages.push({ role: 'user', content: userText });
    const result = await window.miniappsAI.callModel({
      modelId: TEXT_MODEL_ID,
      messages,
      timeoutMs: 60000,
    });
    const text = window.miniappsAI.extractText(result);
    if (!text.trim()) throw new Error('The model returned an empty response. Try again.');
    return text;
  };
}

async function startPage() {
  const t = await initializeHostedTranslations();
  currentTranslate = t;
  const $ = (id) => document.getElementById(id);
  const form = $('promptForm');
  const promptInput = $('promptInput');
  const instructionsInput = $('instructionsInput');
  const contextInput = $('contextInput');
  const styleInput = $('responseStyle');
  const counter = $('promptCounter');
  const status = $('engineStatus');
  const output = $('responseOutput');
  const empty = $('responseEmpty');
  const generateButton = $('generateButton');
  const copyButton = $('copyButton');
  const engine = new PromptEngine(createMiniappsGenerator(), { responseStyle: 'balanced' });

  function setStatus(message, kind = '') {
    status.textContent = message;
    status.className = `engine-status ${kind}`.trim();
    status.hidden = !message;
  }

  function updateCount() {
    counter.textContent = t('prompt.counter', { count: promptInput.value.length });
  }

  promptInput.addEventListener('input', updateCount);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!promptInput.value.trim()) {
      promptInput.focus();
      setStatus(t('prompt.promptRequired'), 'error');
      return;
    }
    generateButton.disabled = true;
    generateButton.textContent = t('prompt.generating');
    copyButton.disabled = true;
    setStatus(t('prompt.working'));
    output.hidden = true;
    empty.hidden = false;
    engine.setDefaultOptions({
      instructions: instructionsInput.value,
      context: contextInput.value,
      responseStyle: styleInput.value,
    });
    try {
      const result = await engine.generate(promptInput.value);
      output.textContent = result;
      output.hidden = false;
      empty.hidden = true;
      copyButton.disabled = false;
      setStatus(t('prompt.complete'), 'success');
    } catch (error) {
      const detail = typeof error?.message === 'string' ? error.message : '';
      setStatus(detail ? `${t('prompt.failed')} ${detail}` : t('prompt.failed'), 'error');
      empty.hidden = false;
    } finally {
      generateButton.disabled = false;
      generateButton.textContent = t('prompt.generate');
    }
  });

  copyButton.addEventListener('click', async () => {
    if (!output.textContent.trim()) return;
    try {
      await navigator.clipboard.writeText(output.textContent);
      setStatus(t('prompt.copied'), 'success');
    } catch {
      setStatus(t('prompt.copyFailed'), 'error');
    }
  });

  form.addEventListener('reset', () => {
    window.setTimeout(() => {
      output.textContent = '';
      output.hidden = true;
      empty.hidden = false;
      copyButton.disabled = true;
      setStatus('');
      updateCount();
    }, 0);
  });
  updateCount();
}

document.addEventListener('DOMContentLoaded', () => {
  startPage().catch(() => {
    const status = document.getElementById('engineStatus');
    if (status) {
      status.textContent = currentTranslate('prompt.startupFailed');
      status.className = 'engine-status error';
      status.hidden = false;
    }
  });
});
