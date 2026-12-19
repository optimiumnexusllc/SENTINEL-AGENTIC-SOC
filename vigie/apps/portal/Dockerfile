# Portail Vigie (Next.js, sortie standalone), non-root.
# Contexte de build = racine du monorepo vigie/ :
#   docker build -f apps/portal/Dockerfile -t vigie-portal .
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY apps/portal/package.json apps/portal/package-lock.json ./
RUN npm ci
COPY apps/portal/ ./
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN useradd --no-create-home --uid 10001 vigie
WORKDIR /app
# Bundle autonome produit par `output: 'standalone'` + assets statiques.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER vigie
EXPOSE 3000
CMD ["node", "server.js"]
