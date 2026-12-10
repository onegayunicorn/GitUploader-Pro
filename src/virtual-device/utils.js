export function log(message, logger = console.info) {
  if (typeof logger === 'function') logger(`[${new Date().toISOString()}] ${message}`);
}

export function celsiusToKelvin(value) {
  if (!Number.isFinite(value)) throw new TypeError('Temperature must be finite.');
  return value + 273.15;
}

export function temperatureRise(powerW, thermalResistance) {
  if (!Number.isFinite(powerW) || powerW < 0) throw new RangeError('Power must be a finite non-negative number.');
  if (!Number.isFinite(thermalResistance) || thermalResistance < 0) throw new RangeError('Thermal resistance must be a finite non-negative number.');
  return powerW * thermalResistance;
}

export function clamp(value, min, max) {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    throw new RangeError('Clamp values must be finite and ordered.');
  }
  return Math.min(Math.max(value, min), max);
}

export function requireRange(name, value, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}.`);
  }
  return value;
}

export function requirePositive(name, value, allowZero = false) {
  if (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0)) {
    throw new RangeError(`${name} must be a finite ${allowZero ? 'non-negative' : 'positive'} number.`);
  }
  return value;
}
