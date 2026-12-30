FROM node:22.24.0-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependances
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM base AS compilation
COPY --from=dependances /app/node_modules ./node_modules
COPY . .
RUN mkdir -p public && npm run build

FROM base AS execution
ENV NODE_ENV=production PORT=3210 HOSTNAME=0.0.0.0
# Les gestionnaires de paquets sont inutiles à l'exécution : surface d'attaque réduite.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn* /opt/yarn*
# Fichiers détenus par root : le serveur ne peut pas modifier son propre code.
COPY --from=compilation /app/public ./public
COPY --from=compilation /app/.next/standalone ./
COPY --from=compilation /app/.next/static ./.next/static
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3210
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/sante').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
