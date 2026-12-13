import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The six insertion points a site can fill without overriding a plugin-owned Starlight component. */
export const EXTENSION_KEYS = ['head', 'headerEnd', 'footerBefore', 'footerAfter', 'articleBefore', 'articleAfter'] as const;
export type ExtensionKey = (typeof EXTENSION_KEYS)[number];

/** Each value as the site wrote it, trimmed: a path (relative to the project root, or absolute) or a module specifier. */
export type ParsedExtensions = Partial<Record<ExtensionKey, string>>;

const SUPPORTED = EXTENSION_KEYS.join(', ');

/**
 * Validates the `extensions` option: an object whose keys are among EXTENSION_KEYS and whose values are non-empty
 * strings. Errors name the key, so a build failure points at the value that caused it. No file is read here.
 */
export function parseExtensions(value: unknown): ParsedExtensions {
  if (value === undefined) return {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Hagilight extensions options must be an object.');
  }
  const parsed: ParsedExtensions = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!(EXTENSION_KEYS as readonly string[]).includes(key)) {
      throw new TypeError(`Hagilight extensions has an unknown key "${key}". Supported keys: ${SUPPORTED}.`);
    }
    if (typeof entry !== 'string' || !entry.trim()) {
      throw new TypeError(`Hagilight extensions.${key} must be a non-empty string: a path to an Astro component or a module specifier.`);
    }
    parsed[key as ExtensionKey] = entry.trim();
  }
  return parsed;
}

/**
 * Whether a value names a file rather than a module. A leading `.` or `/`, or an absolute path, names a file;
 * anything else (for example `@acme/site/FooterNote.astro`) is passed through to the bundler unchanged.
 */
export function isPathLike(value: string): boolean {
  return value.startsWith('.') || value.startsWith('/') || isAbsolute(value);
}

/**
 * Resolves one extension value. Path-like values become absolute paths, relative ones against the project root,
 * and must exist; module specifiers are returned as written. A missing file fails with the key and the resolved path.
 */
export function resolveExtensionPath(key: ExtensionKey, value: string, root: URL): string {
  if (!isPathLike(value)) return value;
  const absolute = isAbsolute(value) ? value : fileURLToPath(new URL(value, root));
  if (!existsSync(absolute)) {
    throw new Error(`Hagilight extensions.${key} points to a file that does not exist: ${absolute}`);
  }
  return absolute;
}

/** Resolves every configured extension against the project root. */
export function resolveExtensions(parsed: ParsedExtensions, root: URL): ParsedExtensions {
  const resolved: ParsedExtensions = {};
  for (const key of EXTENSION_KEYS) {
    const value = parsed[key];
    if (value !== undefined) resolved[key] = resolveExtensionPath(key, value, root);
  }
  return resolved;
}
