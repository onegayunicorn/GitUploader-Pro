function flattenCatalog(value, prefix = '', output = {}) {
  Object.entries(value || {}).forEach(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) flattenCatalog(child, path, output);
    else if (typeof child === 'string') output[path] = child;
  });
  return output;
}

export async function initializeHostedTranslations() {
  if (typeof window.miniappI18n?.t === 'function') {
    return (key, values) => window.miniappI18n.t(key, values);
  }
  let messages = {};
  try {
    const response = await fetch(new URL('./locales/en.json', import.meta.url), { cache: 'no-cache' });
    if (!response.ok) throw new Error('catalog unavailable');
    messages = flattenCatalog(await response.json());
  } catch {
    messages = {};
  }
  try {
    const featureResponse = await fetch(new URL('./src/i18n/pagesBuilder.json', import.meta.url), { cache: 'no-cache' });
    if (featureResponse.ok) Object.assign(messages, flattenCatalog(await featureResponse.json()));
  } catch {
    // The managed locale catalog remains sufficient if this optional fallback is unavailable.
  }
  const translate = (key, values = {}) => {
    const template = messages[key] || key;
    return template.replace(/\{([^}]+)\}/g, (match, name) => (
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
    ));
  };
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    const key = element.getAttribute('data-i18n');
    if (key) element.textContent = translate(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
    const key = element.getAttribute('data-i18n-placeholder');
    if (key) element.setAttribute('placeholder', translate(key));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((element) => {
    const key = element.getAttribute('data-i18n-title');
    if (key) element.setAttribute('title', translate(key));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((element) => {
    const key = element.getAttribute('data-i18n-aria-label');
    if (key) element.setAttribute('aria-label', translate(key));
  });
  return translate;
}
