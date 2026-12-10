const HOST_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/i;

export default class VirtualHost {
  constructor(mappings = []) {
    if (!Array.isArray(mappings)) throw new TypeError('Virtual hosts must be a list.');
    this.mappings = mappings.map((mapping) => {
      const host = String(mapping?.host || '').trim().toLowerCase();
      const dir = String(mapping?.dir || '').trim().replace(/^\/+|\/+$/g, '');
      if (!HOST_PATTERN.test(host)) throw new Error('Enter a valid virtual host name.');
      if (!dir || dir.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Enter a safe site folder path.');
      return { host, dir };
    });
    const names = this.mappings.map((mapping) => mapping.host);
    if (new Set(names).size !== names.length) throw new Error('Virtual host names must be unique.');
  }

  resolve(host) {
    const name = String(host || '').trim().toLowerCase().split(':')[0];
    return this.mappings.find((mapping) => mapping.host === name)?.dir ?? null;
  }

  toJSON() {
    return { mappings: this.mappings };
  }
}
