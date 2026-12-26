# syntax=docker/dockerfile:1
# One image per demo site: --build-arg DEMO=demo-web | demo-starlight-web | demo-docusaurus-web.
# The default npm registry is the public one (check:registry forbids private mirrors in committed files).
# On the LAN, pass NPM_REGISTRY as a build variable in Coolify.
FROM node:24-bookworm-slim AS build

ARG NPM_REGISTRY=https://registry.npmjs.org/
ENV npm_config_registry=${NPM_REGISTRY}
# pnpm 12 reads the registry from ~/.npmrc, not from npm_config_registry.
RUN printf 'registry=%s\n' "${NPM_REGISTRY}" > /root/.npmrc
ARG PNPM_VERSION=12.16.1
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app

# Dependency layer: rebuilt only when the lockfile or the workspace settings change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN pnpm install --offline --frozen-lockfile

ARG DEMO=demo-web
ENV NODE_OPTIONS=--max-old-space-size=6144
# Packages first (tsc -b), then the chosen example. Astro writes dist/, Docusaurus writes build/.
RUN pnpm run build \
 && pnpm --filter "./examples/${DEMO}" run build \
 && if [ -d "examples/${DEMO}/dist" ]; then mv "examples/${DEMO}/dist" /out; else mv "examples/${DEMO}/build" /out; fi

FROM nginx:alpine
COPY --from=build /out /usr/share/nginx/html
# Relative directory redirects: behind the HTTPS proxy an absolute Location points at the wrong host.
RUN printf 'absolute_redirect off;\n' > /etc/nginx/conf.d/00-relative-redirect.conf \
 && if [ -f /usr/share/nginx/html/404.html ]; then printf 'error_page 404 /404.html;\n' > /etc/nginx/conf.d/01-not-found.conf; fi \
 && nginx -t
EXPOSE 80
