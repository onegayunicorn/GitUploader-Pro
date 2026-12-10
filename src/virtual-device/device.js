import { DEFAULT_CONFIG } from './config.js';
import { celsiusToKelvin, requirePositive, requireRange, temperatureRise } from './utils.js';

export class VirtualDevice {
  constructor(options = {}) {
    const cfg = { ...DEFAULT_CONFIG.device, ...options };
    this.voltage = requireRange('Voltage', Number(cfg.powerVoltage), DEFAULT_CONFIG.limits.voltage.min, DEFAULT_CONFIG.limits.voltage.max);
    this.maxCurrent = requireRange('Maximum current', Number(cfg.maxCurrent), DEFAULT_CONFIG.limits.maxCurrent.min, DEFAULT_CONFIG.limits.maxCurrent.max);
    this.ambientTempC = Number(cfg.temperature);
    this.thermalResistance = requireRange('Thermal resistance', Number(cfg.thermalResistance), DEFAULT_CONFIG.limits.thermalResistance.min, DEFAULT_CONFIG.limits.thermalResistance.max);
    this.thermalTimeConstant = requirePositive('Thermal time constant', Number(cfg.thermalTimeConstant));
    if (!Number.isFinite(this.ambientTempC) || this.ambientTempC < -100 || this.ambientTempC > 200) {
      throw new RangeError('Ambient temperature must be between -100 and 200 °C.');
    }
    this.current = 0;
    this.power = 0;
    this.tempK = celsiusToKelvin(this.ambientTempC);
  }

  setCurrent(value) {
    requirePositive('Current', Number(value), true);
    this.current = Math.min(Number(value), this.maxCurrent);
    this.power = this.voltage * this.current;
    return this.getState();
  }

  setMaxCurrent(value) {
    const maximum = Number(value);
    if (!Number.isFinite(maximum) || maximum < DEFAULT_CONFIG.limits.maxCurrent.min || maximum > DEFAULT_CONFIG.limits.maxCurrent.max) {
      throw new RangeError('Maximum current is outside the supported range.');
    }
    this.maxCurrent = maximum;
    if (this.current > maximum) this.setCurrent(maximum);
    return this.getState();
  }

  setVoltage(value) {
    const voltage = Number(value);
    if (!Number.isFinite(voltage) || voltage < DEFAULT_CONFIG.limits.voltage.min || voltage > DEFAULT_CONFIG.limits.voltage.max) {
      throw new RangeError('Voltage is outside the supported range.');
    }
    this.voltage = voltage;
    this.power = this.voltage * this.current;
    return this.getState();
  }

  setThermalResistance(value) {
    const resistance = Number(value);
    if (!Number.isFinite(resistance) || resistance < DEFAULT_CONFIG.limits.thermalResistance.min || resistance > DEFAULT_CONFIG.limits.thermalResistance.max) {
      throw new RangeError('Thermal resistance is outside the supported range.');
    }
    this.thermalResistance = resistance;
    return this.getState();
  }

  tick(dt) {
    const seconds = Number(dt);
    if (!Number.isFinite(seconds) || seconds < DEFAULT_CONFIG.limits.dt.min || seconds > DEFAULT_CONFIG.limits.dt.max) {
      throw new RangeError('Simulation step must be between 0 and 1 second.');
    }
    if (seconds === 0) return this.getState();
    const targetTempC = this.ambientTempC + temperatureRise(this.power, this.thermalResistance);
    const coolingFactor = Math.exp(-seconds / this.thermalTimeConstant);
    const currentTempC = this.tempK - 273.15;
    const nextTempC = targetTempC + (currentTempC - targetTempC) * coolingFactor;
    this.tempK = celsiusToKelvin(nextTempC);
    return this.getState();
  }

  getState() {
    return {
      voltage: this.voltage,
      maxCurrent: this.maxCurrent,
      current: this.current,
      power: this.power,
      ambientTempC: this.ambientTempC,
      temperatureC: this.tempK - 273.15,
      thermalResistance: this.thermalResistance,
      targetTemperatureC: this.ambientTempC + temperatureRise(this.power, this.thermalResistance),
    };
  }

  reset() {
    this.current = 0;
    this.power = 0;
    this.tempK = celsiusToKelvin(this.ambientTempC);
    return this.getState();
  }
}
