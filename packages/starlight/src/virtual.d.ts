declare module 'virtual:hagilight-starlight/rss-config' {
  const config: import('./rss-renderer.js').StarlightRssRuntimeConfig;
  export default config;
}

declare module 'virtual:hagilight-starlight/og-type' {
  const config: { consumerOgType: boolean };
  export default config;
}
