# Build context: repository root (see docker-compose.yml).
FROM node:24-alpine AS plugin
WORKDIR /plugin
COPY weather-panel/package.json weather-panel/package-lock.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund
COPY weather-panel/ ./
RUN npm test && npm run build

FROM grafana/grafana:latest
USER root
RUN mkdir -p /var/lib/grafana-plugins && chown -R grafana:root /var/lib/grafana-plugins
COPY --from=plugin --chown=grafana:root /plugin/dist /var/lib/grafana-plugins/gmoffette-weatherbriefing-panel
USER grafana
