export const DEFAULT_CONFIG = Object.freeze({
  tickRateHz: 30,
  device: Object.freeze({
    powerVoltage: 5,
    maxCurrent: 0.5,
    temperature: 25,
    thermalResistance: 30,
    thermalTimeConstant: 35,
  }),
  limits: Object.freeze({
    voltage: Object.freeze({ min: 0.1, max: 48 }),
    maxCurrent: Object.freeze({ min: 0.01, max: 10 }),
    thermalResistance: Object.freeze({ min: 0.1, max: 100 }),
    dt: Object.freeze({ min: 0, max: 1 }),
  }),
});
