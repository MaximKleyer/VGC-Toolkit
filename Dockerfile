# One container for the hosted demo: FastAPI serves the built UI and the
# API on $PORT, and forwards /sim/* to the Showdown sidecar beside it.

FROM node:24-slim AS web
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json frontend/
RUN npm --prefix frontend ci
# The Battle tab bundles sim/protocol.mjs, which lives outside frontend/.
COPY sim/protocol.mjs sim/
COPY frontend frontend
RUN npm --prefix frontend run build

FROM node:24-slim AS sim
WORKDIR /app/sim
COPY sim/package.json sim/package-lock.json ./
RUN npm ci --omit=dev

FROM python:3.12-slim
WORKDIR /app
COPY --from=node:24-slim /usr/local/bin/node /usr/local/bin/node
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY vgc_toolkit vgc_toolkit
COPY sim sim
COPY --from=sim /app/sim/node_modules sim/node_modules
COPY --from=web /app/frontend/dist frontend/dist
COPY scripts/start-hosted.sh .
ENV SIM_PORT=8001 SIM_PROXY_URL=http://127.0.0.1:8001 VGC_READ_ONLY=1
CMD ["bash", "start-hosted.sh"]
