const MODEL_URL = new URL('./model.json', import.meta.url);
const KERNEL_URL = new URL('./kernel.wgsl', import.meta.url);

export async function loadModel(url = MODEL_URL) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Model description could not be loaded.');
  const model = await response.json();
  const inputSize = Number(model.input_dim);
  const outputSize = Number(model.output_dim);
  if (!Number.isInteger(inputSize) || !Number.isInteger(outputSize) || inputSize < 1 || outputSize < 1) {
    throw new Error('Model dimensions are invalid.');
  }
  if (!Array.isArray(model.weights) || model.weights.length !== inputSize * outputSize ||
      !Array.isArray(model.bias) || model.bias.length !== outputSize ||
      !model.weights.concat(model.bias).every(Number.isFinite)) {
    throw new Error('Model parameters are invalid.');
  }
  if (model.activation !== 'relu' || model.weight_layout !== 'output-major') {
    throw new Error('This demo supports output-major dense layers with ReLU only.');
  }
  return model;
}

export function runCpuInference(model, inputValues) {
  validateInput(model, inputValues);
  return Array.from({ length: model.output_dim }, (_, outputIndex) => {
    let sum = model.bias[outputIndex];
    for (let inputIndex = 0; inputIndex < model.input_dim; inputIndex += 1) {
      sum += model.weights[outputIndex * model.input_dim + inputIndex] * inputValues[inputIndex];
    }
    return Math.max(sum, 0);
  });
}

function validateInput(model, inputValues) {
  if (!Array.isArray(inputValues) || inputValues.length !== model.input_dim || !inputValues.every(Number.isFinite)) {
    throw new Error(`Enter exactly ${model.input_dim} finite numbers.`);
  }
}

export async function createWebGPUDevice() {
  if (!navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return null;
  return adapter.requestDevice();
}

export async function runWebGPUInference(device, model, inputValues) {
  validateInput(model, inputValues);
  if (!device || !globalThis.GPUBufferUsage || !globalThis.GPUMapMode) {
    throw new Error('WebGPU is unavailable in this browser.');
  }
  const inputBytes = model.input_dim * Float32Array.BYTES_PER_ELEMENT;
  const weightBytes = model.weights.length * Float32Array.BYTES_PER_ELEMENT;
  const biasBytes = model.bias.length * Float32Array.BYTES_PER_ELEMENT;
  const outputBytes = model.output_dim * Float32Array.BYTES_PER_ELEMENT;
  const buffers = [];
  const makeBuffer = (descriptor) => {
    const buffer = device.createBuffer(descriptor);
    buffers.push(buffer);
    return buffer;
  };
  try {
    const inputBuffer = makeBuffer({ size: inputBytes, usage: globalThis.GPUBufferUsage.STORAGE | globalThis.GPUBufferUsage.COPY_DST });
    const weightBuffer = makeBuffer({ size: weightBytes, usage: globalThis.GPUBufferUsage.STORAGE | globalThis.GPUBufferUsage.COPY_DST });
    const biasBuffer = makeBuffer({ size: biasBytes, usage: globalThis.GPUBufferUsage.STORAGE | globalThis.GPUBufferUsage.COPY_DST });
    const outputBuffer = makeBuffer({ size: outputBytes, usage: globalThis.GPUBufferUsage.STORAGE | globalThis.GPUBufferUsage.COPY_SRC });
    const uniformBuffer = makeBuffer({ size: 8, usage: globalThis.GPUBufferUsage.UNIFORM | globalThis.GPUBufferUsage.COPY_DST });
    const readBuffer = makeBuffer({ size: outputBytes, usage: globalThis.GPUBufferUsage.COPY_DST | globalThis.GPUBufferUsage.MAP_READ });

    device.queue.writeBuffer(inputBuffer, 0, new Float32Array(inputValues));
    device.queue.writeBuffer(weightBuffer, 0, new Float32Array(model.weights));
    device.queue.writeBuffer(biasBuffer, 0, new Float32Array(model.bias));
    device.queue.writeBuffer(uniformBuffer, 0, new Uint32Array([model.input_dim, model.output_dim]));

    const shaderResponse = await fetch(KERNEL_URL);
    if (!shaderResponse.ok) throw new Error('WebGPU shader could not be loaded.');
    const shader = device.createShaderModule({ code: await shaderResponse.text() });
    const pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: shader, entryPoint: 'main' },
    });
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: inputBuffer } },
        { binding: 1, resource: { buffer: weightBuffer } },
        { binding: 2, resource: { buffer: biasBuffer } },
        { binding: 3, resource: { buffer: outputBuffer } },
        { binding: 4, resource: { buffer: uniformBuffer } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil(model.output_dim / 64));
    pass.end();
    encoder.copyBufferToBuffer(outputBuffer, 0, readBuffer, 0, outputBytes);
    device.queue.submit([encoder.finish()]);
    await readBuffer.mapAsync(globalThis.GPUMapMode.READ);
    const result = Array.from(new Float32Array(readBuffer.getMappedRange().slice(0)));
    readBuffer.unmap();
    return result;
  } finally {
    buffers.forEach((buffer) => {
      try { buffer.destroy(); } catch { /* Device teardown may already own the buffer. */ }
    });
  }
}
