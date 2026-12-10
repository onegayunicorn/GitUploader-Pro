import VirtualHost from '../config/virtualHost.js';
import { Oscillator } from '../lib/oscillator.js';

/** Build reviewable static files for GitHub Pages. This does not create a backend server. */
export function buildPagesServer({ settings, pageHtml }) {
  if (!settings || typeof pageHtml !== 'string' || !pageHtml) throw new Error('Build a page preview before preparing its files.');
  const sitePath = `sites/${String(settings.slug || '').replace(/^\/+|\/+$/g, '')}`;
  if (!/^sites\/[a-z0-9-]{1,48}$/i.test(sitePath)) throw new Error('Choose a valid Pages folder name.');
  const oscillator = new Oscillator({
    frequency: settings.frequency,
    amplitude: settings.gain,
    waveform: settings.waveform,
  });
  const hosts = new VirtualHost([{ host: settings.host, dir: `${sitePath}/` }]);
  const config = oscillator.toJSON();
  config.siteTitle = settings.title;
  config.virtualHost = settings.host;
  return [
    { path: `${sitePath}/index.html`, content: pageHtml },
    { path: `${sitePath}/oscillator-config.json`, content: JSON.stringify(config, null, 2) },
    { path: `${sitePath}/virtual-hosts.json`, content: JSON.stringify(hosts.toJSON(), null, 2) },
  ];
}
