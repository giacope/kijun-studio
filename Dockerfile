FROM node:24-bookworm-slim AS deps
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /studio
COPY package*.json ./
COPY packages/checks/package.json packages/checks/package.json
COPY packages/law/package.json packages/law/package.json
RUN npm ci --no-audit --no-fund && ln -s /studio/node_modules /node_modules

FROM deps AS worker
COPY packages ./packages
COPY server/worker.mjs server/worker.mjs
USER node
ENTRYPOINT ["node","/studio/server/worker.mjs"]

FROM deps AS web
COPY --from=docker:29-cli /usr/local/bin/docker /usr/local/bin/docker
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-noto-cjk python3 && rm -rf /var/lib/apt/lists/*
COPY . .
RUN npm run build
ENV CHROME_PATH=/usr/bin/chromium PORT=3000 DATA_DIR=/data
ENTRYPOINT ["bash","scripts/container-start.sh"]
