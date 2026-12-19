# API Vigie — image multi-étapes, non-root, sans dépendances de dev au runtime.
# Contexte de build = racine du monorepo vigie/ :
#   docker build -f apps/api/Dockerfile -t vigie-api .
FROM node:22-bookworm-slim AS build
WORKDIR /app
# 1) Dépendances d'abord (cache) : seuls les manifestes.
COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm ci
# 2) Sources + configs de build, puis compilation stricte -> dist/main.js.
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json ./
COPY apps/api/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
# Utilisateur non-root (uid aligné sur le securityContext k8s et sur regtimer).
RUN useradd --no-create-home --uid 10001 vigie
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
USER vigie
EXPOSE 3000
# Entrée vérifiée : `node dist/main.js` démarre Nest et sert /healthz.
CMD ["node", "dist/main.js"]
