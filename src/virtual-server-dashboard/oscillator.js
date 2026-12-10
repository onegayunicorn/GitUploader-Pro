export function waveSample(type, angle, harmonics = 3) {
  if (type === 'square') return Math.sin(angle) >= 0 ? 1 : -1;
  if (type === 'triangle') return (2 / Math.PI) * Math.asin(Math.sin(angle));
  if (type === 'sawtooth') return 2 * ((angle / (Math.PI * 2) + 1) % 1) - 1;
  if (type === 'custom') {
    const count = Math.max(1, Math.min(8, Number(harmonics) || 1));
    let sample = 0;
    for (let n = 1; n <= count; n += 1) sample += Math.sin(angle * n) / n;
    return Math.max(-1, Math.min(1, sample * 0.8));
  }
  return Math.sin(angle);
}
