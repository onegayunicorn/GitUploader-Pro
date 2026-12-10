import { VirtualDevice } from './device.js';
import { celsiusToKelvin, clamp, temperatureRise } from './utils.js';

export function runVirtualDeviceTests() {
  let checks = 0;
  const assert = (condition, label) => {
    if (!condition) throw new Error(`Check failed: ${label}`);
    checks += 1;
  };
  const near = (actual, expected, tolerance = 1e-8) => Math.abs(actual - expected) <= tolerance;

  assert(near(celsiusToKelvin(0), 273.15), 'Celsius to Kelvin conversion');
  assert(near(temperatureRise(2, 3), 6), 'power and thermal resistance');
  assert(clamp(12, 0, 10) === 10, 'clamp upper bound');

  const device = new VirtualDevice({ powerVoltage: 5, maxCurrent: 0.2, temperature: 25, thermalResistance: 30, thermalTimeConstant: 10 });
  device.setCurrent(0.1);
  assert(near(device.getState().power, 0.5), 'P = V times I');
  assert(near(device.setCurrent(0.3).current, 0.2), 'current limit');
  device.setMaxCurrent(0.1);
  assert(near(device.getState().current, 0.1), 'dynamic current ceiling');
  device.setMaxCurrent(0.2);
  device.setCurrent(0.1);
  device.tick(1);
  assert(device.getState().temperatureC > 25, 'device heats under load');
  device.setCurrent(0);
  const beforeCooling = device.getState().temperatureC;
  device.tick(1);
  assert(device.getState().temperatureC < beforeCooling, 'device cools when load is removed');
  assert(near(device.reset().temperatureC, 25), 'reset returns to ambient');

  let rejected = false;
  try { device.tick(2); } catch { rejected = true; }
  assert(rejected, 'unsafe time step rejected');
  return { checks, passed: true };
}
