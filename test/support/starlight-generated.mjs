import { fileURLToPath, pathToFileURL } from 'node:url';
import hagilight from '@hagicode/hagilight-starlight';

/** The repository root, used as the Astro project root. Paths under it are normalized in snapshots. */
export const PROJECT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** The project root as an Astro root URL, without a doubled trailing slash. */
export const PROJECT_ROOT_URL = pathToFileURL(PROJECT_ROOT);

/**
 * Runs the plugin's `config:setup` and the integration's `astro:config:setup`, then returns the generated
 * component map, the Vite virtual-module loader and the route middleware the plugin registered.
 */
export function runStarlightSetup(options = {}, { config = {}, astroConfig = {} } = {}) {
  const integrations = [];
  const middleware = [];
  let updated;
  hagilight(options).hooks['config:setup']({
    astroConfig: { site: 'https://example.com/', base: '/', root: PROJECT_ROOT_URL, ...astroConfig },
    config: { components: {}, ...config },
    updateConfig: (value) => { updated = value; },
    addIntegration: (integration) => integrations.push(integration),
    addRouteMiddleware: (entry) => middleware.push(entry),
  });
  let vitePlugin;
  integrations[0].hooks['astro:config:setup']({
    config: { root: PROJECT_ROOT_URL, markdown: { processor: { name: 'satteri', options: { hastPlugins: [] } } } },
    logger: { warn() {} },
    injectRoute() {},
    updateConfig: (value) => { vitePlugin ??= value.vite?.plugins?.[0]; },
  });
  return {
    updated,
    components: updated.components,
    middleware,
    load(id) {
      const resolved = vitePlugin.resolveId(id);
      return resolved ? vitePlugin.load(resolved) : undefined;
    },
  };
}

/**
 * Replaces the per-run instance id and the checkout path, so a snapshot is the same on every machine.
 * The checkout root is matched both as written and as it appears inside a generated JavaScript string literal,
 * where each backslash is doubled (Windows paths). Every separator after `<ROOT>` is then written as `/`.
 */
export function normalizeGenerated(text, root = PROJECT_ROOT) {
  const checkout = root.replace(/[\\/]+$/u, '');
  const escapedCheckout = checkout.replaceAll('\\', '\\\\');
  return text
    .replaceAll(escapedCheckout, '<ROOT>')
    .replaceAll(checkout, '<ROOT>')
    .replace(/<ROOT>[^"'`\s]*/gu, (path) => path.replace(/\\+|\//gu, '/'))
    .replace(/virtual:hagilight-starlight\/[0-9a-f-]{36}\//gu, 'virtual:hagilight-starlight/<instance>/');
}

/** The generated source of every plugin-owned component, keyed by component name, with normalized text. */
export function generatedSources(options, setup = {}) {
  const generated = runStarlightSetup(options, setup);
  const sources = {};
  for (const [name, id] of Object.entries(generated.components)) {
    if (typeof id !== 'string' || !id.startsWith('virtual:hagilight-starlight/')) continue;
    sources[name] = normalizeGenerated(generated.load(id) ?? '');
  }
  return { ...generated, sources };
}
