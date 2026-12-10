struct Uniforms {
  inputSize: u32,
  outputSize: u32,
};

@group(0) @binding(0) var<storage, read> inputValues: array<f32>;
@group(0) @binding(1) var<storage, read> weights: array<f32>;
@group(0) @binding(2) var<storage, read> biases: array<f32>;
@group(0) @binding(3) var<storage, read_write> outputValues: array<f32>;
@group(0) @binding(4) var<uniform> dimensions: Uniforms;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let outputIndex = gid.x;
  if (outputIndex >= dimensions.outputSize) {
    return;
  }
  var total = biases[outputIndex];
  for (var inputIndex: u32 = 0u; inputIndex < dimensions.inputSize; inputIndex += 1u) {
    let weightIndex = outputIndex * dimensions.inputSize + inputIndex;
    total += weights[weightIndex] * inputValues[inputIndex];
  }
  outputValues[outputIndex] = max(total, 0.0);
}
