/** Maps a route or document locale to one of the ten shared site locales; unknown values become en-US. */
export function normalizeSiteLocale(locale?: string | null): string {
  const normalized = locale?.trim().replaceAll('_', '-').toLowerCase();
  if (normalized === 'zh' || normalized === 'zh-cn' || normalized === 'zh-hans' || normalized === 'root') {
    return 'zh-CN';
  }
  if (normalized === 'zh-hant' || normalized === 'zh-tw' || normalized === 'zh-hk') {
    return 'zh-Hant';
  }
  if (normalized === 'en' || normalized === 'en-us' || !normalized) {
    return 'en-US';
  }
  const canonical = ['ja-JP', 'ko-KR', 'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU']
    .find((candidate) => candidate.toLowerCase() === normalized);
  return canonical ?? 'en-US';
}
