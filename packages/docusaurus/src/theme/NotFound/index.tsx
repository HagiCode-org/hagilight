import NotFoundDefaults from '@theme-init/NotFound';
import { usePluginData } from '@docusaurus/useGlobalData';
import type { ReactElement } from 'react';
import { PLUGIN_NAME, type HagilightGlobalData } from '../../global-data.js';
import { NotFoundRedirectPage } from './NotFoundRedirectPage.js';

/**
 * The Docusaurus 404 page. By default it is the tiny redirect page: no navbar or footer, a 5 second
 * countdown, then the HagiCode index. `notFound: false` or `notFound: { redirect: false }` keeps the
 * Docusaurus page, whose content still reports `not_found_viewed` (see `NotFound/Content`).
 */
export default function NotFound(): ReactElement {
  const { options } = usePluginData(PLUGIN_NAME) as HagilightGlobalData;
  if (!options.notFound.enabled) return <NotFoundDefaults />;
  return <NotFoundRedirectPage redirect={options.notFound} />;
}
