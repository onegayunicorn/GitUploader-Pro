import { initializeHostedTranslations } from './hosted-localization.js';
import { DEFAULT_CONFIG } from './src/virtual-device/config.js';
import { DeviceController } from './src/virtual-device/controller.js';
import { runVirtualDeviceTests } from './src/virtual-device/test.js';

const $ = (id) => document.getElementById(id);
const ui = {
  form: $('deviceForm'), voltage: $('voltageInput'), maxCurrent: $('maxCurrentInput'), thermal: $('thermalInput'), current: $('currentInput'),
  currentValue: $('currentValue'), hint: $('controlHint'), start: $('startButton'), pause: $('pauseButton'), reset: $('resetButton'), test: $('testButton'),
  status: $('deviceStatus'), state: $('simulationState'), stateDot: $('stateDot'), elapsed: $('elapsedTime'),
  voltageReadout: $('voltageReadout'), currentReadout: $('currentReadout'), powerReadout: $('powerReadout'), temperature: $('temperatureReadout'),
  target: $('temperatureTarget'), tempCondition: $('tempCondition'), temperatureBar: $('temperatureBar'), meter: document.querySelector('[role="meter"]'),
};
let t = (key, values) => window.miniappI18n?.t(key, values) ?? key;
let controller;
let deviceId;
let running = false;
let elapsed = 0;
let previousFrame = 0;
let animationFrame = 0;

function format(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function showStatus(message, error = false) {
  ui.status.textContent = message;
  ui.status.classList.toggle('error', error);
  ui.status.hidden = !message;
}

function setRunning(next) {
  running = next;
  ui.start.disabled = next;
  ui.pause.disabled = !next;
  ui.stateDot.classList.toggle('running', next);
  ui.state.textContent = t(next ? 'virtualDevice.running' : 'virtualDevice.paused');
  if (!next && animationFrame) cancelAnimationFrame(animationFrame);
  if (next) {
    previousFrame = performance.now();
    animationFrame = requestAnimationFrame(frame);
  }
}

function updateLimits() {
  if (!ui.maxCurrent.validity.valid) return;
  const max = Number(ui.maxCurrent.value);
  if (!Number.isFinite(max)) return;
  ui.current.max = String(max);
  const current = Math.min(Number(ui.current.value), max);
  ui.current.value = String(current);
  ui.currentValue.value = `${format(current, 2)} A`;
  ui.currentValue.textContent = `${format(current, 2)} A`;
  ui.hint.textContent = t('virtualDevice.currentHintValue', { value: format(max, 2) });
}

function applySettings() {
  if (!controller || !deviceId) return;
  const voltage = Number(ui.voltage.value);
  const maximum = Number(ui.maxCurrent.value);
  const thermal = Number(ui.thermal.value);
  const current = Number(ui.current.value);
  if (![voltage, maximum, thermal, current].every(Number.isFinite)) return;
  controller.setDeviceMaxCurrent(deviceId, maximum);
  controller.setDeviceVoltage(deviceId, voltage);
  controller.setDeviceThermalResistance(deviceId, thermal);
  controller.setDeviceCurrent(deviceId, Math.min(current, maximum));
  renderState();
}

function renderState() {
  const state = controller.getDeviceState(deviceId);
  ui.voltageReadout.innerHTML = `${format(state.voltage)} <small>V</small>`;
  ui.currentReadout.innerHTML = `${format(state.current)} <small>A</small>`;
  ui.powerReadout.innerHTML = `${format(state.power)} <small>W</small>`;
  ui.temperature.innerHTML = `${format(state.temperatureC, 1)} <small>°C</small>`;
  ui.target.textContent = t('virtualDevice.targetCaptionValue', { value: format(state.targetTemperatureC, 1) });
  ui.elapsed.textContent = `${format(elapsed, 1)} s`;
  const rise = Math.max(0, state.temperatureC - state.ambientTempC);
  const bar = Math.min(100, rise / Math.max(1, state.targetTemperatureC - state.ambientTempC || 1) * 100);
  ui.temperatureBar.style.width = `${bar}%`;
  ui.temperatureBar.classList.toggle('warm', rise >= 5);
  ui.tempCondition.classList.toggle('warm', rise >= 5);
  ui.tempCondition.textContent = t(rise >= 5 ? 'virtualDevice.warm' : 'virtualDevice.ambient');
  ui.meter.setAttribute('aria-valuenow', String(Math.round(bar)));
}

function frame(now) {
  if (!running) return;
  const dt = Math.min(Math.max((now - previousFrame) / 1000, 0), 0.1);
  previousFrame = now;
  if (dt > 0) {
    try {
      controller.tick(dt);
      elapsed += dt;
      renderState();
    } catch {
      setRunning(false);
      showStatus(t('virtualDevice.simulationError'), true);
      return;
    }
  }
  animationFrame = requestAnimationFrame(frame);
}

function initializeDevice() {
  const values = {
    powerVoltage: Number(ui.voltage.value),
    maxCurrent: Number(ui.maxCurrent.value),
    temperature: DEFAULT_CONFIG.device.temperature,
    thermalResistance: Number(ui.thermal.value),
    thermalTimeConstant: DEFAULT_CONFIG.device.thermalTimeConstant,
  };
  controller = new DeviceController();
  deviceId = controller.createDevice(values);
  controller.setDeviceCurrent(deviceId, Number(ui.current.value));
  renderState();
}

async function start() {
  try {
    await initializeHostedTranslations();
    t = (key, values) => window.miniappI18n?.t(key, values) ?? key;
  } catch {
    // The English source labels remain available if hosted translations cannot load.
  }
  ui.current.setAttribute('aria-label', t('virtualDevice.currentLabel'));
  ui.state.textContent = t('virtualDevice.ready');
  updateLimits();
  initializeDevice();

  ui.maxCurrent.addEventListener('input', () => {
    if (!ui.maxCurrent.validity.valid) return;
    updateLimits();
    try { applySettings(); } catch { showStatus(t('virtualDevice.invalidSettings'), true); }
  });
  ui.current.addEventListener('input', () => {
    ui.currentValue.value = `${format(Number(ui.current.value), 2)} A`;
    ui.currentValue.textContent = `${format(Number(ui.current.value), 2)} A`;
    applySettings();
  });
  [ui.voltage, ui.thermal].forEach((input) => input.addEventListener('change', () => {
    if (!ui.form.reportValidity()) return;
    try { applySettings(); } catch { showStatus(t('virtualDevice.invalidSettings'), true); }
  }));
  ui.form.addEventListener('submit', (event) => event.preventDefault());
  ui.start.addEventListener('click', () => {
    if (!ui.form.reportValidity()) return;
    try {
      applySettings();
      showStatus('');
      setRunning(true);
    } catch {
      showStatus(t('virtualDevice.invalidSettings'), true);
    }
  });
  ui.pause.addEventListener('click', () => setRunning(false));
  ui.reset.addEventListener('click', () => {
    setRunning(false);
    ui.state.textContent = t('virtualDevice.ready');
    elapsed = 0;
    initializeDevice();
    showStatus(t('virtualDevice.resetDone'));
  });
  ui.test.addEventListener('click', () => {
    try {
      const result = runVirtualDeviceTests();
      showStatus(t('virtualDevice.testsPassed', { count: result.checks }));
    } catch {
      showStatus(t('virtualDevice.testsFailed'), true);
    }
  });
}

start().catch(() => showStatus(t('virtualDevice.startupError'), true));
window.addEventListener('pagehide', () => {
  running = false;
  if (animationFrame) cancelAnimationFrame(animationFrame);
});
