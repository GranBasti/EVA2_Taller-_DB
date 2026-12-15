# Backend PISYS. Sin dependencias obligatorias: oracledb (modo Thin) y mongodb se instalan solo si se usan.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
COPY scripts ./scripts
RUN mkdir -p /app/storage && chown -R node:node /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/api/salud || exit 1
CMD ["node", "src/index.js"]
