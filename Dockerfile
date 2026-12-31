# syntax=docker/dockerfile:1

# ===== BASE =====
FROM node:26-slim AS base

WORKDIR /app

COPY package.json package-lock.json ./

# ===== DEPENDENCIAS DE PRODUCAO =====
# Separado do build para nao ser refeito a cada mudanca de codigo
FROM base AS prod-deps

RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# ===== BUILD =====
FROM base AS builder

RUN --mount=type=cache,target=/root/.npm npm ci

COPY nest-cli.json tsconfig.json tsconfig.build.json .swcrc ./
COPY src ./src

RUN npm run build

# ===== RUNTIME =====
FROM gcr.io/distroless/nodejs26-debian13:nonroot AS runner

WORKDIR /app

ENV NODE_ENV=production

# Sem --chown: a aplicacao le os proprios arquivos, mas nao pode altera-los
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

# Tag exibida em /healthcheck (sem ela, aparece "dev")
ARG APP_VERSION
ENV APP_VERSION=${APP_VERSION}

EXPOSE 3000

# O Swarm so envia requisicoes e segue o deploy quando a replica esta saudavel.
# Usa o Node porque a imagem nao tem shell nem curl.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --start-interval=1s --retries=3 \
    CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/healthcheck').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["dist/main"]
