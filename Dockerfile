# build stage
FROM --platform=$BUILDPLATFORM ghcr.io/pnpm/pnpm:12-alpine@sha256:8d85b4dffb4b325c009f4819ab10ac24b240d8bef894e54acc07351ecf926a85 AS pnpm

FROM --platform=$BUILDPLATFORM node:26-alpine3.25@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS build-stage

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

COPY --from=pnpm /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# production stage
FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc

ARG VERSION_TAG=latest

LABEL \
    org.label-schema.schema-version="1.0" \
    org.label-schema.version="$VERSION_TAG" \
    org.opencontainers.image.title="Homer Image" \
    org.opencontainers.image.description="A dead simple static Home-Page for your server to keep your services on hand, from a simple yaml configuration file." \
    org.opencontainers.image.ref.name="b4bz/homer:${VERSION_TAG}" \
    org.opencontainers.image.version="$VERSION_TAG" \
    org.opencontainers.image.licenses="Apache-2.0 license" \
    org.opencontainers.image.source="https://github.com/homer-dashboard/homer" \
    org.opencontainers.image.url="https://hub.docker.com/r/b4bz/homer"

ENV GID=1000 \
    UID=1000 \
    PORT=8080 \
    SUBFOLDER="/_" \
    INIT_ASSETS=1 \
    IPV6_DISABLE=0

RUN addgroup -S lighttpd -g ${GID} && adduser -D -S -u ${UID} lighttpd lighttpd && \
    apk add -U --no-cache tzdata lighttpd

WORKDIR /www

COPY lighttpd.conf /lighttpd.conf
COPY lighttpd-ipv6.sh /etc/lighttpd/ipv6.sh
COPY entrypoint.sh /entrypoint.sh
COPY --from=build-stage --chown=${UID}:${GID} /app/dist /www/
COPY --from=build-stage --chown=${UID}:${GID} /app/dist/assets /www/default-assets

USER ${UID}:${GID}

HEALTHCHECK --start-period=10s --start-interval=1s --interval=30s --timeout=5s --retries=3 \
    CMD wget --no-verbose -Y off --tries=1 --spider http://127.0.0.1:${PORT}/ || exit 1

EXPOSE ${PORT}

ENTRYPOINT ["/bin/sh", "/entrypoint.sh"]
