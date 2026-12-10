import { initializeHostedTranslations } from './hosted-localization.js';
import { buildPromptPipeline } from './src/prompt-engine/pipeline.js';
import { PromptEngine } from './src/prompt-engine/promptEngine.js';
import { combineSourceText, readSourceFiles } from './src/prompt-engine/sourcePipeline.js';

const TEXT_MODEL_ID = 'dc2db118-7888-466a-a8d1-bf9d96bab4b6';
let currentTranslate = (key) => key;

function createMiniappsGenerator() {
  return async (prompt, options = {}) => {
    if (!window.miniappsAI?.callModel || !window.miniappsAI?.extractText) {
      throw new Error('AI generation is not available in this app session.');
    }
    const request = buildPromptPipeline({
      prompt,
      task: options.pipelineGoal,
      context: options.context,
      instructions: options.instructions,
      responseStyle: options.responseStyle,
    });
    const result = await window.miniappsAI.callModel({
      modelId: TEXT_MODEL_ID,
      messages: [
        { role: 'system', content: request.systemMessage },
        { role: 'user', content: request.userMessage },
      ],
      timeoutMs: 60000,
    });
    const text = window.miniappsAI.extractText(result);
    if (!text.trim()) throw new Error('The model returned an empty response. Try again.');
    return text;
  };
}

function sourceErrorKey(error) {
  const code = error?.message;
  const keys = {
    SOURCE_TOO_MANY_FILES: 'prompt.tooManyFiles',
    SOURCE_FILE_TOO_LARGE: 'prompt.fileTooLarge',
    SOURCE_UNSUPPORTED_FILE: 'prompt.unsupportedFile',
    SOURCE_FILE_READ_FAILED: 'prompt.fileReadFailed',
    SOURCE_TOO_LONG: 'prompt.sourceTooLong',
  };
  return keys[code] || 'prompt.fileReadFailed';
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
  const goalInput = $('pipelineGoal');
  const sourceFilesInput = $('sourceFilesInput');
  const sourceFilesPanel = $('sourceFilesPanel');
  const sourceFilesSummary = $('sourceFilesSummary');
  const sourceFilesList = $('sourceFilesList');
  const clearSourceFilesButton = $('clearSourceFilesButton');
  const counter = $('promptCounter');
  const status = $('engineStatus');
  const output = $('responseOutput');
  const empty = $('responseEmpty');
  const generateButton = $('generateButton');
  const copyButton = $('copyButton');
  const stages = {
    prepare: $('pipelinePrepare'),
    generate: $('pipelineGenerate'),
    ready: $('pipelineReady'),
  };
  const engine = new PromptEngine(createMiniappsGenerator());
  let attachedSources = [];

  function setStatus(message, kind = '') {
    status.textContent = message;
    status.className = `engine-status ${kind}`.trim();
    status.hidden = !message;
  }

  function setStage(current = '') {
    const order = ['prepare', 'generate', 'ready'];
    order.forEach((name, index) => {
      const element = stages[name];
      element.classList.toggle('is-active', name === current);
      element.classList.toggle('is-done', Boolean(current) && index < order.indexOf(current));
      element.classList.toggle('is-error', current === 'error' && name === 'generate');
    });
  }

  function updateCount() {
    counter.textContent = t('prompt.counter', { count: promptInput.value.length });
  }

  function renderAttachedSources() {
    sourceFilesList.replaceChildren();
    sourceFilesPanel.hidden = attachedSources.length === 0;
    clearSourceFilesButton.hidden = attachedSources.length === 0;
    sourceFilesSummary.textContent = t('prompt.filesAttached', { count: attachedSources.length });
    attachedSources.forEach((source) => {
      const item = document.createElement('li');
      item.textContent = `${source.name} · ${source.text.length.toLocaleString()} chars`;
      sourceFilesList.append(item);
    });
  }

  promptInput.addEventListener('input', updateCount);
  sourceFilesInput.addEventListener('change', async () => {
    const files = Array.from(sourceFilesInput.files || []);
    if (!files.length) return;
    sourceFilesInput.disabled = true;
    generateButton.disabled = true;
    attachedSources = [];
    renderAttachedSources();
    setStatus(t('prompt.readingFiles'));
    try {
      const sources = await readSourceFiles(files);
      if (!sources.length) {
        setStatus(t('prompt.noReadableContent'), 'error');
        return;
      }
      combineSourceText(contextInput.value, sources);
      attachedSources = sources;
      renderAttachedSources();
      setStatus(t('prompt.filesReady', { count: sources.length }), 'success');
    } catch (error) {
      setStatus(t(sourceErrorKey(error)), 'error');
    } finally {
      sourceFilesInput.value = '';
      sourceFilesInput.disabled = false;
      generateButton.disabled = false;
    }
  });

  clearSourceFilesButton.addEventListener('click', () => {
    attachedSources = [];
    sourceFilesInput.value = '';
    renderAttachedSources();
    setStatus(t('prompt.filesRemoved'), 'success');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!promptInput.value.trim()) {
      promptInput.focus();
      setStatus(t('prompt.promptRequired'), 'error');
      setStage('');
      return;
    }
    let sourceContext;
    try {
      sourceContext = combineSourceText(contextInput.value, attachedSources);
    } catch (error) {
      setStatus(t(sourceErrorKey(error)), 'error');
      setStage('');
      return;
    }
    generateButton.disabled = true;
    copyButton.disabled = true;
    setStatus(t('prompt.working'));
    setStage('prepare');
    output.hidden = true;
    empty.hidden = false;
    engine.setDefaultOptions({
      instructions: instructionsInput.value,
      context: sourceContext,
      responseStyle: styleInput.value,
      pipelineGoal: goalInput.value,
    });
    try {
      setStage('generate');
      const result = await engine.generate(promptInput.value);
      output.textContent = result;
      output.hidden = false;
      empty.hidden = true;
      copyButton.disabled = false;
      setStage('ready');
      setStatus(t('prompt.complete'), 'success');
    } catch (error) {
      const detail = typeof error?.message === 'string' ? error.message : '';
      setStage('error');
      setStatus(detail ? `${t('prompt.failed')} ${detail}` : t('prompt.failed'), 'error');
      empty.hidden = false;
    } finally {
      generateButton.disabled = false;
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
      attachedSources = [];
      sourceFilesInput.value = '';
      renderAttachedSources();
      output.textContent = '';
      output.hidden = true;
      empty.hidden = false;
      copyButton.disabled = true;
      setStage('');
      setStatus('');
      updateCount();
    }, 0);
  });
  renderAttachedSources();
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
