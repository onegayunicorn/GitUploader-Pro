const MAX_FILES = 5;
const MAX_FILE_BYTES = 128 * 1024;
const MAX_SOURCE_CHARS = 24000;
const ALLOWED_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.json', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.html', '.css', '.xml', '.yaml', '.yml', '.py', '.java', '.c', '.h', '.cpp', '.rs', '.go',
  '.sh', '.sql', '.log', '.toml', '.ini', '.env.example', '.wgsl', '.swift',
]);

function extensionOf(name) {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.env.example')) return '.env.example';
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot) : '';
}

/** Read only small, user-selected text/code files. Nothing is uploaded by this helper. */
export async function readSourceFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return [];
  if (files.length > MAX_FILES) throw new Error('SOURCE_TOO_MANY_FILES');

  const sources = [];
  for (const file of files) {
    if (!ALLOWED_EXTENSIONS.has(extensionOf(file.name))) throw new Error('SOURCE_UNSUPPORTED_FILE');
    if (!Number.isFinite(file.size) || file.size > MAX_FILE_BYTES) throw new Error('SOURCE_FILE_TOO_LARGE');
    let text;
    try {
      text = await file.text();
    } catch {
      throw new Error('SOURCE_FILE_READ_FAILED');
    }
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (text.includes('\u0000')) throw new Error('SOURCE_UNSUPPORTED_FILE');
    if (!text.trim()) continue;
    sources.push({ name: file.name, text });
  }
  combineSourceText('', sources);
  return sources;
}

/** Combine pasted text and attached files into one bounded, clearly labeled source block. */
export function combineSourceText(pastedText = '', attachments = []) {
  const pasted = typeof pastedText === 'string' ? pastedText.trim() : '';
  const fileBlocks = (Array.isArray(attachments) ? attachments : [])
    .filter((item) => item && typeof item.name === 'string' && typeof item.text === 'string')
    .map((item) => `File: ${item.name}\n${item.text.trim()}`)
    .filter((block) => block.trim());
  const combined = [pasted ? `Pasted source:\n${pasted}` : '', ...fileBlocks]
    .filter(Boolean)
    .join('\n\n');
  if (combined.length > MAX_SOURCE_CHARS) throw new Error('SOURCE_TOO_LONG');
  return combined;
}

export const sourcePipelineLimits = Object.freeze({
  maxFiles: MAX_FILES,
  maxFileBytes: MAX_FILE_BYTES,
  maxSourceChars: MAX_SOURCE_CHARS,
});
