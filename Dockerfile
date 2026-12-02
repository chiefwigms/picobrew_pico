# ---------------------------------------------------------------------------
# Stage 1 - build the React SPA.
#
# The frontend is staged at /build/frontend so that Vite's outDir
# '../app/static/react' (frontend/vite.config.js) resolves to
# /build/app/static/react, mirroring the repository layout. Building the
# bundle in the image keeps a stale artifact out of git and out of the
# shipped image.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS frontend-builder

WORKDIR /build

COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN cd frontend && npm ci --no-audit --no-fund

COPY frontend/ ./frontend/
RUN cd frontend && npm run build


# ---------------------------------------------------------------------------
# Stage 2 - the Flask / SocketIO server.
# ---------------------------------------------------------------------------
FROM python:3.10-slim

ENV HOST=0.0.0.0
ENV PORT=80

WORKDIR /picobrew_pico

RUN apt-get update && \
    apt-get install -y bluez bluetooth git gcc g++ && \
    apt-get clean

RUN pip3 install -U pip

# initialize an empty remote git repository linked folder
RUN git init && git remote add origin https://github.com/chiefwigms/picobrew_pico.git && git fetch origin --prune && git checkout --track origin/master

# Avoid cache purge by adding requirements first
COPY requirements.txt /picobrew_pico/requirements.txt
RUN pip install -r requirements.txt

COPY . /picobrew_pico

# The SPA bundle built in stage 1 replaces anything present in the context.
COPY --from=frontend-builder /build/app/static/react /picobrew_pico/app/static/react

CMD python3 server.py ${HOST} ${PORT}
