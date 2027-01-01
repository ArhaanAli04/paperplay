# The agent server with everything it needs: Python, FastAPI, PyMuPDF, resvg, and Node with the player and the sandbox.
# Built from the top of the repository:  docker build -f agents/Dockerfile .
# Render runs it, and so would any other host. Both starting images are pinned by their fingerprint.

FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS node
WORKDIR /app
COPY package.json package-lock.json ./
COPY app/package.json app/
COPY player/package.json player/
COPY sandbox/package.json sandbox/
COPY trial/package.json trial/
COPY worker/package.json worker/
# QuickJS, the engine of the sandbox, and nothing else
RUN npm ci --workspace sandbox --include-workspace-root=false --omit=dev --ignore-scripts --no-audit --no-fund

FROM python:3.13-slim@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f AS packages
RUN pip install --no-cache-dir --root-user-action=ignore uv==0.11.32
WORKDIR /app/agents
COPY agents/pyproject.toml agents/uv.lock ./
RUN UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never uv sync --locked --no-dev --compile-bytecode

FROM python:3.13-slim@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f
# Only the program itself, without npm. It needs three small libraries, and they come from the same Debian
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/lib/x86_64-linux-gnu/libatomic.so.1 /usr/lib/x86_64-linux-gnu/libstdc++.so.6 /usr/lib/x86_64-linux-gnu/libgcc_s.so.1 /usr/lib/x86_64-linux-gnu/
WORKDIR /app/agents
COPY --from=packages /app/agents/.venv .venv
COPY player /app/player
COPY sandbox /app/sandbox
COPY --from=node /app/node_modules/quickjs-emscripten-core /app/node_modules/quickjs-emscripten-core
COPY --from=node /app/node_modules/@jitl /app/node_modules/@jitl
# What the stand-ins hand on, until the real agents are there
COPY tests/known-concepts/route /app/tests/known-concepts/route
COPY agents/paperplay_agents paperplay_agents
ENV PATH="/app/agents/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=10000
# Nothing in here may change the program: it belongs to root, and the server runs as nobody
USER nobody
CMD ["sh", "-c", "exec uvicorn paperplay_agents.main:app --host 0.0.0.0 --port $PORT --no-server-header"]
