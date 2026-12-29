# Container for Google Cloud Run.
#   gcloud run deploy premier-api --source . --region us-central1
FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY db ./db
COPY scripts ./scripts

# Cloud Run provides PORT (default 8080).
USER node
CMD ["node", "src/index.js"]
