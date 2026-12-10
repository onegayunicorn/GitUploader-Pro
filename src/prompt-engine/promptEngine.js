export class PromptEngine {
  constructor(generateFn, defaultOptions = {}) {
    if (typeof generateFn !== 'function') {
      throw new TypeError('generateFn must be a function.');
    }
    this._generateFn = generateFn;
    this._defaultOptions = { ...defaultOptions };
  }

  setDefaultOptions(options) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('Options must be an object.');
    }
    this._defaultOptions = { ...this._defaultOptions, ...options };
  }

  async generate(prompt, overrideOptions = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) {
      throw new Error('Enter a prompt first.');
    }
    if (!overrideOptions || typeof overrideOptions !== 'object' || Array.isArray(overrideOptions)) {
      throw new TypeError('Override options must be an object.');
    }
    const options = { ...this._defaultOptions, ...overrideOptions };
    const result = await this._generateFn(prompt.trim(), options);
    if (typeof result !== 'string' || !result.trim()) {
      throw new Error('The generator returned no text.');
    }
    return result.trim();
  }
}
