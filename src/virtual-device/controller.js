import { DEFAULT_CONFIG } from './config.js';
import { VirtualDevice } from './device.js';

export class DeviceController {
  constructor() {
    this.devices = new Map();
    this.nextId = 1;
  }

  createDevice(options = {}) {
    const id = this.nextId++;
    this.devices.set(id, new VirtualDevice(options));
    return id;
  }

  getDevice(id) {
    const device = this.devices.get(Number(id));
    if (!device) throw new Error(`Device ${id} not found.`);
    return device;
  }

  setDeviceCurrent(id, current) {
    return this.getDevice(id).setCurrent(current);
  }

  setDeviceMaxCurrent(id, maximum) {
    return this.getDevice(id).setMaxCurrent(maximum);
  }

  setDeviceVoltage(id, voltage) {
    return this.getDevice(id).setVoltage(voltage);
  }

  setDeviceThermalResistance(id, value) {
    return this.getDevice(id).setThermalResistance(value);
  }

  tick(dt) {
    for (const device of this.devices.values()) device.tick(dt);
    return this.getSnapshots();
  }

  getDeviceState(id) {
    return this.getDevice(id).getState();
  }

  getSnapshots() {
    return Array.from(this.devices, ([id, device]) => ({ id, ...device.getState() }));
  }

  reset(id) {
    if (id === undefined) {
      for (const device of this.devices.values()) device.reset();
      return this.getSnapshots();
    }
    return this.getDevice(id).reset();
  }

  async run(seconds, step = 1 / DEFAULT_CONFIG.tickRateHz) {
    const duration = Number(seconds);
    const dt = Number(step);
    if (!Number.isFinite(duration) || duration < 0 || duration > 3600) throw new RangeError('Duration must be between 0 and 3600 seconds.');
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1) throw new RangeError('Step must be greater than 0 and no more than 1 second.');
    const count = Math.ceil(duration / dt);
    for (let index = 0; index < count; index += 1) {
      this.tick(Math.min(dt, duration - index * dt));
      if (index % 120 === 119) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return this.getSnapshots();
  }
}
